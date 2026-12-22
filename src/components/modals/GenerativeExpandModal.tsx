import React, { useState } from 'react';
import { Expand } from 'lucide-react';
import { useEditorStore } from '../../store/useEditorStore';
import { ExpandPreset, MAX_EXPAND_PIXELS, planExpand } from '../../core/ai/generativeExpand';
import { canRunAiInpaint } from '../../core/ai/AiInpaint';
import { Button, Modal } from '../ui';
import { notify } from '../common/ToastContainer';

const PRESETS: { id: ExpandPreset; label: string }[] = [
  { id: 'around', label: 'All around' },
  { id: '1:1', label: 'Square 1:1' },
  { id: '4:5', label: 'Portrait 4:5' },
  { id: '9:16', label: 'Story 9:16' },
  { id: '16:9', label: 'Wide 16:9' },
  { id: '3:2', label: 'Photo 3:2' },
];

/** Grows the canvas and lets on-device AI paint the new edges. */
export const GenerativeExpandModal: React.FC = () => {
  const { modalOpen, openModal, document: doc, generativeExpand } = useEditorStore();
  const [preset, setPreset] = useState<ExpandPreset>('around');
  const plan = planExpand(doc.width, doc.height, preset);
  const tooLarge = plan.width * plan.height > MAX_EXPAND_PIXELS;
  const available = canRunAiInpaint();

  // Frame diagram: the new canvas, with the photo where it will sit.
  const scale = 150 / Math.max(plan.width, plan.height);

  const apply = () => {
    openModal(null);
    void generativeExpand(plan).then((result) => {
      if (result === 'expanded') notify(`Expanded to ${plan.width} × ${plan.height} px`, 'success');
      else if (result === 'cancelled') notify('Expand cancelled. Nothing was changed.', 'info');
      else if (result === 'too-large') notify('That size is too large to expand in the browser', 'warn');
      else notify('The AI model could not run on this device', 'warn');
    });
  };

  return (
    <Modal
      open={modalOpen === 'generative-expand'}
      onClose={() => openModal(null)}
      titleId="generative-expand-title"
      title={
        <span className="inline-flex items-center gap-2">
          <Expand size={15} className="text-pea-accent" aria-hidden="true" />
          <span>Generative expand</span>
        </span>
      }
      footer={
        <>
          <Button variant="secondary" onClick={() => openModal(null)}>
            Cancel
          </Button>
          <Button variant="primary" onClick={apply} disabled={tooLarge || !available}>
            Expand
          </Button>
        </>
      }
    >
      <div className="space-y-4 text-xs text-pea-text">
        <p className="text-ui-xs text-pea-muted">
          Adds room around the photo and lets on-device AI paint it to match. Works best on skies, walls, grass,
          water and other open backgrounds. The painted edges land on their own layer, under your photo.
        </p>

        <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="New shape">
          {PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              role="radio"
              aria-checked={preset === p.id}
              onClick={() => setPreset(p.id)}
              className={`py-2 rounded-md border text-center cursor-pointer ${
                preset === p.id
                  ? 'bg-pea-accent/20 border-pea-accent text-pea-bright font-semibold'
                  : 'bg-pea-darkest border-pea-border text-pea-text hover:text-pea-bright'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-4">
          <div
            className="relative shrink-0 rounded-sm border border-dashed border-pea-accent/60 bg-[repeating-conic-gradient(#ffffff10_0_25%,transparent_0_50%)] [background-size:10px_10px]"
            style={{ width: plan.width * scale, height: plan.height * scale }}
            aria-hidden="true"
          >
            <div
              className="absolute bg-pea-accent/40 border border-pea-accent rounded-[2px]"
              style={{ left: plan.dx * scale, top: plan.dy * scale, width: doc.width * scale, height: doc.height * scale }}
            />
          </div>
          <div className="space-y-1 font-mono text-ui-xs">
            <div>
              {doc.width} × {doc.height} px
            </div>
            <div className="text-pea-muted">↓</div>
            <div className={tooLarge ? 'text-red-400 font-semibold' : 'text-emerald-400 font-semibold'}>
              {plan.width} × {plan.height} px
            </div>
          </div>
        </div>

        {tooLarge && (
          <p className="text-ui-xs text-red-400">
            Too large to paint in the browser. Make the photo smaller first with Image size.
          </p>
        )}
        {!available && (
          <p className="text-ui-xs text-red-400">This device does not have enough memory for the AI model.</p>
        )}
        <p className="text-ui-xs text-pea-muted">
          Uses the 30 MB Remove object model, downloaded once. A large photo can take a minute; you can cancel.
        </p>
      </div>
    </Modal>
  );
};
