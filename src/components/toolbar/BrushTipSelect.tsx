import React, { useEffect, useRef } from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import { getBrushTip, loadBrushTipFile, restoreBrushTip } from '../../utils/brushTip';
import { notify } from '../common/ToastContainer';
import type { ToolOptions } from '../../types/editor';

type Tip = NonNullable<ToolOptions['brushPreset']>;

const TIP_DEFAULTS: Record<Tip, Partial<ToolOptions>> = {
  round: { brushHardness: 0.9, brushSpacing: 0.25 },
  airbrush: { brushHardness: 0.2, brushSpacing: 0.12 },
  calligraphy: { brushHardness: 0.95, brushSpacing: 0.08 },
  chalk: { brushHardness: 0.75, brushSpacing: 0.22 },
  splatter: { brushHardness: 0.9, brushSpacing: 0.45 },
  custom: { brushSpacing: 0.5 },
};

export const BrushTipSelect: React.FC = () => {
  const value = useEditorStore((state) => state.toolOptions.brushPreset ?? 'round');
  const setToolOptions = useEditorStore((state) => state.setToolOptions);
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    void restoreBrushTip();
  }, []);

  const apply = (tip: Tip) => setToolOptions({ brushPreset: tip, ...TIP_DEFAULTS[tip] });

  const onFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      await loadBrushTipFile(file);
      apply('custom');
      notify('Custom brush tip loaded', 'success');
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Could not load the brush tip.', 'error');
    }
  };

  return (
    <label className="flex items-center space-x-1 border-l border-pea-border pl-2.5">
      <span>Tip:</span>
      <select
        aria-label="Brush tip"
        value={value}
        onChange={(event) => {
          const next = event.target.value;
          if (next === 'load') fileInput.current?.click();
          else if (next === 'custom' && !getBrushTip()) fileInput.current?.click();
          else apply(next as Tip);
        }}
        className="bg-pea-darkest border border-pea-border px-1.5 py-0.5 text-pea-bright text-xs focus:outline-hidden cursor-pointer"
      >
        <option value="round">Round</option>
        <option value="airbrush">Soft airbrush</option>
        <option value="calligraphy">Calligraphy</option>
        <option value="chalk">Textured chalk</option>
        <option value="splatter">Splatter</option>
        <option value="custom">Custom image</option>
        <option value="load">Load image…</option>
      </select>
      <input ref={fileInput} type="file" accept="image/*" className="hidden" onChange={onFile} />
    </label>
  );
};
