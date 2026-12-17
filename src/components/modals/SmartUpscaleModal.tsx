import React, { useState } from 'react';
import { Maximize2 } from 'lucide-react';
import { useEditorStore } from '../../store/useEditorStore';
import { scaleGuides } from '../../core/canvasReframe';
import { smartUpscaleImageData } from '../../core/filters/smartUpscale';
import { getCanvasLimits } from '../../utils/canvasHelper';
import { runWithProgress } from '../../store/useProgressStore';
import { Button, Modal } from '../ui';
import { notify } from '../common/ToastContainer';

export const SmartUpscaleModal: React.FC = () => {
  const { modalOpen, openModal, document: doc, layers, pushHistory } = useEditorStore();
  const [scale, setScale] = useState<2 | 4>(2);
  const [sharpness, setSharpness] = useState(55);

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

    void runWithProgress(
      {
        label: `Smart upscaling ${scale}×`,
        detail: `Resampling to ${targetW} × ${targetH} px…`,
        percent: 15,
        completeDetail: `Upscaled to ${targetW} × ${targetH} px`,
      },
      async ({ report, reportAndYield }) => {
        const rasterLayers = layers.filter((l) => !l.isGroup && l.type !== 'adjustment');
        for (let idx = 0; idx < rasterLayers.length; idx++) {
          const layer = rasterLayers[idx];
          const pct = 20 + Math.round((idx / Math.max(1, rasterLayers.length)) * 70);
          await reportAndYield(pct, `Upscaling "${layer.name}"…`);

          const srcData = layer.ctx.getImageData(0, 0, layer.width, layer.height);
          const upscaled = smartUpscaleImageData(srcData, scale, sharpness);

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
        pushHistory(`Smart Upscale ${scale}×`, { guidesBefore });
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
        <p className="text-ui-xs text-pea-muted">
          Enlarge low-resolution photos using Lanczos-3 resampling and Contrast-Adaptive Sharpening so edges stay crisp.
        </p>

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

        <div className="space-y-1">
          <div className="flex justify-between">
            <span className="text-pea-bright">Detail crispness (CAS)</span>
            <span className="font-mono text-pea-accent">{sharpness}%</span>
          </div>
          <input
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
