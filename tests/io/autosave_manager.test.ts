import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  AutosaveManager,
  MemoryAutosaveStorage,
  AutosaveProjectSource,
  createAutosaveManager,
  isIndexedDbAvailable,
} from '../../src/core/io/AutosaveManager';
import { ProjectSerializer } from '../../src/core/io/ProjectSerializer';
import { Layer } from '../../src/core/Layer';

function makeProject(): AutosaveProjectSource {
  const layer = new Layer({ name: 'Base', width: 32, height: 32 });
  return {
    name: 'autosave-test',
    width: 32,
    height: 32,
    layers: [layer],
    activeLayerId: layer.id,
  };
}

describe('Autosave manager', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('writes a restorable snapshot and exposes the saved timestamp', async () => {
    const storage = new MemoryAutosaveStorage();
    const manager = new AutosaveManager(storage, { now: () => 1234 });
    manager.start(makeProject);

    await expect(manager.saveIfDirty()).resolves.toBe(true);
    expect(manager.getLastSavedAt()).toBe(1234);
    expect(manager.isDirty()).toBe(false);

    const snapshot = await manager.readSnapshot();
    expect(snapshot).not.toBeNull();
    expect(snapshot!.name).toBe('autosave-test');
    expect(snapshot!.version).toBe(1);

    // The snapshot must be a valid project file, not an opaque blob.
    const restored = await ProjectSerializer.deserialize(snapshot!.projectJson);
    expect(restored.width).toBe(32);
    expect(restored.layers.length).toBe(1);
    expect(restored.layers[0].name).toBe('Base');
  });

  it('does not rewrite storage when nothing changed', async () => {
    const storage = new MemoryAutosaveStorage();
    const writeSpy = vi.spyOn(storage, 'write');
    const manager = new AutosaveManager(storage);
    manager.start(makeProject);

    await manager.saveIfDirty();
    expect(writeSpy).toHaveBeenCalledTimes(1);

    await manager.saveIfDirty();
    expect(writeSpy).toHaveBeenCalledTimes(1);

    manager.markDirty();
    await manager.saveIfDirty();
    expect(writeSpy).toHaveBeenCalledTimes(2);
  });

  it('persists on the configured interval only while dirty', async () => {
    const storage = new MemoryAutosaveStorage();
    const writeSpy = vi.spyOn(storage, 'write');
    const manager = new AutosaveManager(storage, { intervalMs: 1000 });
    manager.start(makeProject);

    await vi.advanceTimersByTimeAsync(1000);
    expect(writeSpy).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(3000);
    expect(writeSpy).toHaveBeenCalledTimes(1);

    manager.markDirty();
    await vi.advanceTimersByTimeAsync(1000);
    expect(writeSpy).toHaveBeenCalledTimes(2);

    manager.stop();
  });

  it('refuses oversized snapshots instead of filling the storage quota', async () => {
    const storage = new MemoryAutosaveStorage();
    const onError = vi.fn();
    const manager = new AutosaveManager(storage, { maxBytes: 64, onError });
    manager.start(makeProject);

    const saved = await manager.saveIfDirty();

    expect(saved).toBe(false);
    expect(onError).toHaveBeenCalledTimes(1);
    expect(onError.mock.calls[0][0].message).toContain('too large to autosave');
    expect(await manager.readSnapshot()).toBeNull();
  });

  it('surfaces storage failures without throwing into the editor', async () => {
    const storage = new MemoryAutosaveStorage();
    vi.spyOn(storage, 'write').mockRejectedValue(new Error('QuotaExceededError'));
    const onError = vi.fn();
    const manager = new AutosaveManager(storage, { onError });
    manager.start(makeProject);

    await expect(manager.saveIfDirty()).resolves.toBe(false);
    expect(onError.mock.calls[0][0].message).toBe('QuotaExceededError');
  });

  it('clears the recovery slot on request', async () => {
    const storage = new MemoryAutosaveStorage();
    const manager = new AutosaveManager(storage);
    manager.start(makeProject);
    await manager.saveIfDirty();

    await manager.clear();
    expect(await manager.readSnapshot()).toBeNull();
    expect(manager.getLastSavedAt()).toBeNull();
  });

  it('stops scheduling work after stop()', async () => {
    const storage = new MemoryAutosaveStorage();
    const writeSpy = vi.spyOn(storage, 'write');
    const manager = new AutosaveManager(storage, { intervalMs: 500 });
    manager.start(makeProject);
    manager.stop();

    manager.markDirty();
    await vi.advanceTimersByTimeAsync(5000);
    expect(writeSpy).not.toHaveBeenCalled();
  });

  it('restarts the timer when the interval setting changes', async () => {
    const storage = new MemoryAutosaveStorage();
    const writeSpy = vi.spyOn(storage, 'write');
    const manager = new AutosaveManager(storage, { intervalMs: 1000 });
    manager.start(makeProject);

    manager.setIntervalMs(5000);
    expect(manager.getIntervalMs()).toBe(5000);

    await vi.advanceTimersByTimeAsync(1000);
    expect(writeSpy).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(4000);
    expect(writeSpy).toHaveBeenCalledTimes(1);

    manager.stop();
  });
  it('falls back to in-memory storage when IndexedDB is unavailable', () => {
    // The vitest node environment has no indexedDB by default.
    expect(isIndexedDbAvailable()).toBe(false);
    const manager = createAutosaveManager();
    expect(manager).toBeInstanceOf(AutosaveManager);
  });
});
