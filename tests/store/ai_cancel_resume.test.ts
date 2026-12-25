import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AiCancelled, cancelAi, cancelCheck, silentWhenCancelled, untilCancelled } from '../../src/core/ai/aiCancel';
import { limitAiJob } from '../../src/core/ai/aiWorkerLimit';
import { useAuthStore } from '../../src/store/useAuthStore';
import { useEditorStore } from '../../src/store/useEditorStore';
import { keepResume, runResume, takeResume } from '../../src/store/signInResume';

describe('stopping AI', () => {
  it('ends the running job, drops its worker and leaves later jobs alone', async () => {
    const stop = vi.fn();
    const job = limitAiJob(new Promise(() => undefined), stop);
    cancelAi();
    await expect(job).rejects.toBeInstanceOf(AiCancelled);
    expect(stop).toHaveBeenCalledOnce();
    expect(await untilCancelled(Promise.resolve(1))).toBe(1);
  });

  it('stops work that was still waiting its turn, and not later work', () => {
    const waiting = cancelCheck();
    expect(waiting).not.toThrow();
    cancelAi();
    expect(waiting).toThrow(AiCancelled);
    expect(cancelCheck()).not.toThrow();
  });

  it('keeps a stopped command silent, but not a failed one', async () => {
    const answered = vi.fn();
    void silentWhenCancelled(async () => {
      throw new AiCancelled();
    })().then(answered, answered);
    await new Promise((r) => setTimeout(r, 0));
    expect(answered).not.toHaveBeenCalled();
    await expect(silentWhenCancelled(async () => Promise.reject(new Error('x')))()).rejects.toThrow('x');
  });
});

describe('carrying on after a sign-in', () => {
  const original = useEditorStore.getState();
  const user = { id: 'u', email: 'a@example.com', name: 'A' };
  beforeEach(() => {
    const kept = new Map<string, string>();
    vi.stubGlobal('sessionStorage', {
      getItem: (key: string) => kept.get(key) ?? null,
      setItem: (key: string, value: string) => void kept.set(key, value),
      removeItem: (key: string) => void kept.delete(key),
    });
    useAuthStore.setState({ initialized: true, user: null });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    useAuthStore.setState({ user: null });
    useEditorStore.setState({ blurBackground: original.blurBackground, activeTool: 'move', modalOpen: null });
  });

  it('is offered once, and not after a long time', () => {
    keepResume({ kind: 'tool', name: 'remove-object' }, 1000);
    expect(takeResume(2000)).toEqual({ resume: { kind: 'tool', name: 'remove-object' } });
    expect(takeResume(2000)).toBeNull();
    keepResume(null, 1000);
    expect(takeResume(1000 + 16 * 60 * 1000)).toBeNull();
  });

  it('starts the command with its settings, only when the sign-in worked', async () => {
    const blurBackground = vi.fn(async () => true);
    useEditorStore.setState({ blurBackground });
    await runResume({ kind: 'command', name: 'blurBackground', args: [10] });
    expect(blurBackground).not.toHaveBeenCalled();
    useAuthStore.setState({ user });
    await runResume({ kind: 'command', name: 'blurBackground', args: [10] });
    expect(blurBackground).toHaveBeenCalledWith(10);
    await runResume({ kind: 'dialog', name: 'export-as' });
    expect(useEditorStore.getState().modalOpen).toBe('export-as');
  });

  it('starts nothing but the known AI commands', async () => {
    const closeAll = vi.fn();
    useEditorStore.setState({ pushHistory: closeAll } as never);
    useAuthStore.setState({ user });
    await runResume({ kind: 'command', name: 'pushHistory', args: [] });
    expect(closeAll).not.toHaveBeenCalled();
    useEditorStore.setState({ pushHistory: original.pushHistory });
  });
});
