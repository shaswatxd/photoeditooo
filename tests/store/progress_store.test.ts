import { describe, it, expect, beforeEach, vi } from 'vitest';
import { useProgressStore, runWithProgress } from '../../src/store/useProgressStore';

describe('Operation Progress Store', () => {
  beforeEach(() => {
    useProgressStore.setState({ task: null });
  });

  it('starts, updates, and finishes a determinate progress task', () => {
    const id = useProgressStore.getState().startTask({
      label: 'Removing Background',
      detail: 'Loading model…',
      percent: 15,
    });

    expect(useProgressStore.getState().task).toMatchObject({
      id,
      label: 'Removing Background',
      detail: 'Loading model…',
      percent: 15,
      status: 'running',
    });

    useProgressStore.getState().updateTask(id, {
      percent: 140,
      detail: 'Refining edges…',
    });

    expect(useProgressStore.getState().task?.percent).toBe(100);
    expect(useProgressStore.getState().task?.detail).toBe('Refining edges…');

    useProgressStore.getState().finishTask(id, { immediate: true });
    expect(useProgressStore.getState().task).toBeNull();
  });

  it('supports indeterminate tasks with null percent', () => {
    const id = useProgressStore.getState().startTask({
      label: 'Loading Image from URL',
      percent: null,
    });

    expect(useProgressStore.getState().task?.percent).toBeNull();
    useProgressStore.getState().finishTask(id, { immediate: true });
    expect(useProgressStore.getState().task).toBeNull();
  });

  it('runs work through runWithProgress and reports intermediate stages', async () => {
    const observed: Array<{ percent: number | null; detail?: string }> = [];

    const result = await runWithProgress(
      {
        label: 'Applying Gaussian Blur',
        detail: 'Reading pixels…',
        percent: 20,
      },
      async ({ report }) => {
        const startTask = useProgressStore.getState().task;
        observed.push({ percent: startTask?.percent ?? null, detail: startTask?.detail });

        report(60, 'Processing blur…');
        const midTask = useProgressStore.getState().task;
        observed.push({ percent: midTask?.percent ?? null, detail: midTask?.detail });

        return 'ok';
      }
    );

    expect(result).toBe('ok');
    expect(observed).toEqual([
      { percent: 20, detail: 'Reading pixels…' },
      { percent: 60, detail: 'Processing blur…' },
    ]);
    expect(useProgressStore.getState().task).toBeNull();
  });

  it('clears progress when work throws an error', async () => {
    await expect(
      runWithProgress({ label: 'Exporting PDF', percent: 10 }, async () => {
        throw new Error('Boom');
      })
    ).rejects.toThrow('Boom');

    expect(useProgressStore.getState().task).toBeNull();
  });

  it('invokes onCancel and clears state when cancelTask is called', () => {
    const onCancel = vi.fn();
    useProgressStore.getState().startTask({
      label: 'Applying Lens Blur',
      percent: 40,
      cancellable: true,
      onCancel,
    });

    expect(useProgressStore.getState().task?.cancellable).toBe(true);
    useProgressStore.getState().cancelTask();

    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(useProgressStore.getState().task).toBeNull();
  });
});
