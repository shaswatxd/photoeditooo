import { useEditorStore } from '../../store/useEditorStore';
import { loadTemplateAssets } from '../../core/templates';
import { OFFLINE_SAMPLE, SampleProject, sampleFileName } from '../../core/sampleProjects';
import { notify } from '../common/ToastContainer';

/** A sample photo that hasn't arrived by then is treated as failed. */
const PHOTO_TIMEOUT_MS = 15000;

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Timed out')), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (err: unknown) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

function openBuilt(sample: SampleProject): void {
  const layers = sample.buildLayers();
  useEditorStore.getState().loadSampleProject({
    name: sampleFileName(sample),
    width: sample.width,
    height: sample.height,
    layers,
    activeLayerId: layers[layers.length - 1]?.id,
  });
}

/**
 * Opens a sample project in a new tab. If its photo can't be loaded, the drawn sample
 * opens instead, so the button always gives the person something to edit.
 */
export async function openSampleProject(sample: SampleProject): Promise<void> {
  try {
    await withTimeout(loadTemplateAssets(sample), PHOTO_TIMEOUT_MS);
  } catch {
    if (sample.id !== OFFLINE_SAMPLE.id) {
      notify(`The photo for "${sample.name}" could not be loaded, so the drawn sample opened instead.`, 'warn');
      useEditorStore.getState().loadSampleProject();
      return;
    }
  }
  if (sample.id === OFFLINE_SAMPLE.id) {
    useEditorStore.getState().loadSampleProject();
    return;
  }
  openBuilt(sample);
}
