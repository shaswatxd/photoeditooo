import React, { useSyncExternalStore } from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import {
  deleteBrushPreset,
  getBrushPresets,
  saveBrushPreset,
  subscribeBrushPresets,
} from '../../utils/brushPresets';
import { notify } from '../common/ToastContainer';

/** Save, apply and delete named brush settings from one compact menu. */
export const BrushPresetMenu: React.FC = () => {
  const presets = useSyncExternalStore(subscribeBrushPresets, getBrushPresets);
  const setToolOptions = useEditorStore((state) => state.setToolOptions);
  const openPromptModal = useEditorStore((state) => state.openPromptModal);

  const handleChange = (event: React.ChangeEvent<HTMLSelectElement>) => {
    const [action, ...rest] = event.target.value.split(':');
    const name = rest.join(':');

    if (action === 'apply') {
      const preset = presets.find((p) => p.name === name);
      if (preset) setToolOptions(preset.settings);
    } else if (action === 'delete') {
      deleteBrushPreset(name);
      notify(`Preset deleted: ${name}`, 'success');
    } else if (action === 'save') {
      openPromptModal({
        title: 'Save brush preset',
        label: 'Preset name:',
        defaultValue: `Brush ${presets.length + 1}`,
        confirmText: 'Save',
        onConfirm: (value) => {
          if (saveBrushPreset(value, useEditorStore.getState().toolOptions)) {
            notify(`Preset saved: ${value.trim()}`, 'success');
          } else {
            notify('Could not save the preset', 'warn');
          }
        },
      });
    }
  };

  return (
    <select
      value=""
      onChange={handleChange}
      aria-label="Brush presets"
      className="shrink-0 w-24 bg-pea-darkest border border-pea-border px-1.5 py-0.5 text-pea-bright text-xs focus:outline-hidden cursor-pointer"
    >
      <option value="" disabled>
        Presets
      </option>
      {presets.map((p) => (
        <option key={p.name} value={`apply:${p.name}`}>
          {p.name}
        </option>
      ))}
      <option value="save:">+ Save current…</option>
      {presets.length > 0 && (
        <optgroup label="Delete">
          {presets.map((p) => (
            <option key={p.name} value={`delete:${p.name}`}>
              Delete {p.name}
            </option>
          ))}
        </optgroup>
      )}
    </select>
  );
};
