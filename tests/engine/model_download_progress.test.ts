import { beforeEach, describe, expect, it } from 'vitest';
import { createDownloadReporter } from '../../src/core/ai/modelDownloadProgress';
import { useProgressStore } from '../../src/store/useProgressStore';

const task = () => useProgressStore.getState().task;

describe('AI model download progress', () => {
  beforeEach(() => useProgressStore.setState({ task: null }));

  it('starts its own task and closes it', () => {
    const download = createDownloadReporter();
    download.report(512, 1024);
    expect(task()).toMatchObject({ percent: 50, detail: 'Downloading AI model… 50%' });
    download.report(2048, 1024);
    expect(task()?.percent).toBe(100);
    download.done();
    expect(task()).toBeNull();
  });

  it('reuses a running command task and leaves it open', () => {
    const id = useProgressStore.getState().startTask({ label: 'Remove Background' });
    const download = createDownloadReporter();
    download.report(3 * 1024 * 1024, null);
    expect(task()).toMatchObject({ id, percent: null, detail: 'Downloading AI model… 3.0 MB' });
    download.done();
    expect(task()).toMatchObject({ id, percent: null, detail: 'Starting AI engine…' });
  });
});
