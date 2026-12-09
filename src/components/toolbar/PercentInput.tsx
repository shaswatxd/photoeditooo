import React, { useState } from 'react';

interface PercentInputProps {
  label: string;
  /** Fraction, 0…1. */
  value: number;
  min: number;
  onChange: (value: number) => void;
}

/**
 * Compact percentage field. The typed text is kept as a draft while the field is
 * focused, so clearing it to type a new number is not clamped mid-edit.
 */
export const PercentInput: React.FC<PercentInputProps> = ({ label, value, min, onChange }) => {
  const [draft, setDraft] = useState<string | null>(null);

  return (
    <label className="flex items-center space-x-1">
      <span>{label}:</span>
      <input
        type="number"
        inputMode="numeric"
        min={min}
        max={100}
        value={draft ?? String(Math.round(value * 100))}
        onFocus={(e) => e.currentTarget.select()}
        onChange={(e) => {
          const text = e.target.value;
          setDraft(text);
          const percent = Number(text);
          // Apply only complete, in-range numbers; blur settles the rest.
          if (text !== '' && percent >= min && percent <= 100) onChange(percent / 100);
        }}
        onBlur={() => {
          if (draft !== null && draft !== '' && Number.isFinite(Number(draft))) {
            onChange(Math.max(min, Math.min(100, Number(draft))) / 100);
          }
          setDraft(null);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur();
        }}
        className="w-11 bg-pea-darkest border border-pea-border px-1 py-0.5 text-pea-bright font-mono text-xs text-right"
      />
      <span>%</span>
    </label>
  );
};
