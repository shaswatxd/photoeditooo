import React, { useState } from 'react';
import { Maximize2 } from 'lucide-react';
import { useEditorStore } from '../../store/useEditorStore';
import { scaleGuides } from '../../core/canvasReframe';
import { smartUpscaleImageData } from '../../core/filters/smartUpscale';
import { aiUpscaleImageData, canAiUpscale, UpscaleCancelled, AI_UPSCALE_MAX_PIXELS } from '../../core/ai/AiUpscale';
import { getCanvasLimits } from '../../utils/canvasHelper';
import { runWithProgress } from '../../store/useProgressStore';
import { Button, Modal } from '../ui';
import { notify } from '../common/ToastContainer';

export const SmartUpscaleModal: React.FC = () => {
  const { modalOpen, openModal, document: doc, layers, pushHistory } = useEditorStore();
  const [scale, setScale] = useState<2 | 4>(2);
  const [sharpness, setSharpness] = useState(55);
  const aiPossible = canAiUpscale(doc.width, doc.height);
  const [method, setMethod] = useState<'ai' | 'fast'>(aiPossible ? 'ai' : 'fast');
  const useAi = method === 'ai' && aiPossible;

  const limits = getCanvasLimits();
  const maxDim = Math.min(limits.maxDimension, 8192);
  const targetW = doc.width * scale;
  const targetH = doc.height * scale;
  const exceedsLimit = targetW > maxDim || targetH > maxDim || targetW * targetH > limits.maxArea;

  const handleApply = () => {
    if (exceedsLimit) {
      notify(`Output size exceeds browser canvas limit (${maxDim}px max)`, 'warn');
      return;
    }

    openModal(null);

    let cancelRequested = false;
    void runWithProgress(
      {
        label: `${useAi ? 'AI upscaling' : 'Smart upscaling'} ${scale}×`,
        detail: `Resampling to ${targetW} × ${targetH} px…`,
        percent: 10,
        completeDetail: `Upscaled to ${targetW} × ${targetH} px`,
        cancellable: useAi,
        onCancel: useAi ? () => { cancelRequested = true; } : undefined,
      },
      async ({ report, reportAndYield, isCancelled }) => {
        const rasterLayers = layers.filter((l) => !l.isGroup && l.type !== 'adjustment');
        // Work out every layer first, so a cancel or error leaves the document as it was.
        const results: ImageData[] = [];
        let aiFailed = false;
        for (let idx = 0; idx < rasterLayers.length; idx++) {
          const layer = rasterLayers[idx];
          const start = 10 + (idx / Math.max(1, rasterLayers.length)) * 80;
          const span = 80 / Math.max(1, rasterLayers.length);
          await reportAndYield(Math.round(start), `Upscaling "${layer.name}"…`);

          const srcData = layer.ctx.getImageData(0, 0, layer.width, layer.height);
          let upscaled: ImageData | null = null;
          if (useAi && !aiFailed && layer.type === 'raster' && canAiUpscale(layer.width, layer.height)) {
            try {
              upscaled = await aiUpscaleImageData(
                srcData,
                scale,
                (fraction, detail) => report(Math.round(start + fraction * span), `"${layer.name}": ${detail}`),
                () => cancelRequested || isCancelled()
              );
            } catch (error) {
              if (error instanceof UpscaleCancelled) {
                notify('Upscale cancelled. Nothing was changed.', 'info');
                return;
              }
              aiFailed = true;
              notify('The AI upscaler could not run on this device, so the fast method was used.', 'warn');
            }
          }
          results.push(upscaled ?? smartUpscaleImageData(srcData, scale, sharpness));
        }

        for (let idx = 0; idx < rasterLayers.length; idx++) {
          const layer = rasterLayers[idx];
          const upscaled = results[idx];

          layer.canvas.width = upscaled.width;
          layer.canvas.height = upscaled.height;
          layer.width = upscaled.width;
          layer.height = upscaled.height;
          layer.x = Math.round(layer.x * scale);
          layer.y = Math.round(layer.y * scale);
          layer.ctx.putImageData(upscaled, 0, 0);

          if (layer.maskCanvas && layer.maskCtx) {
            const maskSrc = layer.maskCtx.getImageData(0, 0, layer.maskCanvas.width, layer.maskCanvas.height);
            const maskUp = smartUpscaleImageData(maskSrc, scale, 0);
            layer.maskCanvas.width = maskUp.width;
            layer.maskCanvas.height = maskUp.height;
            layer.maskCtx.putImageData(maskUp, 0, 0);
          }

          if (layer.type === 'text' && layer.textData) {
            layer.textData = {
              ...layer.textData,
              fontSize: Math.round(layer.textData.fontSize * scale),
            };
          }
          layer.invalidateRenderCache();
        }

        report(95, 'Updating document…');
        const state = useEditorStore.getState();
        const guidesBefore = state.guides;
        // A selection would no longer sit over the same pixels.
        state.selectionMask.clear();
        useEditorStore.setState({
          document: { ...state.document, width: targetW, height: targetH },
          layers: [...state.layers],
          guides: scaleGuides(guidesBefore, scale, scale),
          selectionMask: state.selectionMask,
        });
        pushHistory(`${useAi && !aiFailed ? 'AI' : 'Smart'} Upscale ${scale}×`, { guidesBefore });
        state.fitToScreen();
        notify(`Upscaled to ${targetW} × ${targetH} px`, 'success');
      }
    );
  };

  return (
    <Modal
      open={modalOpen === 'smart-upscale'}
      onClose={() => openModal(null)}
      titleId="smart-upscale-title"
      title={
        <span className="inline-flex items-center gap-2">
          <Maximize2 size={15} className="text-pea-accent" aria-hidden="true" />
          <span>Smart Upscale (2× / 4×)</span>
        </span>
      }
      footer={
        <>
          <Button variant="secondary" onClick={() => openModal(null)}>
            Cancel
          </Button>
          <Button variant="primary" onClick={handleApply} disabled={exceedsLimit}>
            Upscale {scale}×
          </Button>
        </>
      }
    >
      <div className="space-y-4 text-xs text-pea-text">
        <div className="space-y-1">
          <span className="text-pea-bright">Method</span>
          <div className="flex gap-2" role="radiogroup" aria-label="Upscale method">
            {(
              [
                ['ai', 'AI detail', 'Real-ESRGAN, on your device. Slower, sharper.'],
                ['fast', 'Fast', 'Lanczos resampling and sharpening. Instant.'],
              ] as const
            ).map(([id, name, hint]) => {
              const disabled = id === 'ai' && !aiPossible;
              const active = (id === 'ai' ? useAi : !useAi);
              return (
                <button
                  key={id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  disabled={disabled}
                  onClick={() => setMethod(id)}
                  className={`flex-1 py-2 px-2.5 rounded-md border text-left cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                    active
                      ? 'bg-pea-accent/20 border-pea-accent text-pea-bright'
                      : 'bg-pea-darkest border-pea-border text-pea-text hover:text-pea-bright'
                  }`}
                >
                  <div className="text-xs font-semibold">{name}</div>
                  <div className="text-ui-xs text-pea-muted">{hint}</div>
                </button>
              );
            })}
          </div>
          {!aiPossible && (
            <p className="text-ui-xs text-pea-muted">
              AI detail works on images up to {(AI_UPSCALE_MAX_PIXELS / 1_000_000).toFixed(1)} megapixels, on devices with
              at least 4 GB of memory.
            </p>
          )}
          {useAi && (
            <p className="text-ui-xs text-pea-muted">
              First use downloads a 4.9 MB model. It takes seconds with a graphics chip (WebGPU); without one, a large image can take a few minutes. You can cancel.
            </p>
          )}
        </div>

        <div className="flex gap-2">
          {([2, 4] as const).map((factor) => (
            <button
              key={factor}
              type="button"
              onClick={() => setScale(factor)}
              className={`flex-1 py-2.5 rounded-md border text-center cursor-pointer ${
                scale === factor
                  ? 'bg-pea-accent/20 border-pea-accent text-pea-bright font-semibold'
                  : 'bg-pea-darkest border-pea-border text-pea-text hover:text-pea-bright'
              }`}
            >
              <div className="text-sm">{factor}×</div>
              <div className="text-ui-xs text-pea-muted font-mono">
                {doc.width * factor} × {doc.height * factor}
              </div>
            </button>
          ))}
        </div>

        <div className={`space-y-1 ${useAi ? 'hidden' : ''}`}>
          <div className="flex justify-between">
            <span className="text-pea-bright">Detail crispness (CAS)</span>
            <span className="font-mono text-pea-accent">{sharpness}%</span>
          </div>
          <input aria-label="Detail crispness (CAS)"
            type="range"
            min={0}
            max={100}
            value={sharpness}
            onChange={(e) => setSharpness(Number(e.target.value))}
            className="w-full"
          />
        </div>

        <div className="rounded-md bg-pea-darkest border border-pea-border px-3 py-2 flex items-center justify-between font-mono text-ui-xs">
          <span>
            {doc.width} × {doc.height} px
          </span>
          <span className="text-pea-muted">→</span>
          <span className={exceedsLimit ? 'text-red-400 font-semibold' : 'text-emerald-400 font-semibold'}>
            {targetW} × {targetH} px
          </span>
        </div>

        {exceedsLimit && (
          <p className="text-ui-xs text-red-400">
            Target resolution exceeds safe browser canvas memory ({maxDim}px max). Choose 2× or resize the image first.
          </p>
        )}
      </div>
    </Modal>
  );
};
