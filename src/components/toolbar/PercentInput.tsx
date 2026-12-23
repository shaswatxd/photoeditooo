import React, { useRef, useState } from 'react';

interface PercentFieldProps {
  /** Fraction, 0…1. */
  value: number;
  min: number;
  onChange: (value: number) => void;
  /** Called when the field is left, if the value is not what it was on entering. */
  onCommit?: () => void;
  ariaLabel?: string;
  disabled?: boolean;
  className?: string;
}

/**
 * The number field alone, without label or % sign. The typed text is kept as a draft while the field is
 * focused, so clearing it to type a new number is not clamped mid-edit.
 */
export const PercentField: React.FC<PercentFieldProps> = ({
  value,
  min,
  onChange,
  onCommit,
  ariaLabel,
  disabled,
  className = 'w-11 bg-pea-darkest border border-pea-border px-1 py-0.5 text-pea-bright font-mono text-xs text-right',
}) => {
  const [draft, setDraft] = useState<string | null>(null);
  const valueOnFocus = useRef(value);

  return (
    <input
      type="number"
      inputMode="numeric"
      min={min}
      max={100}
      aria-label={ariaLabel}
      disabled={disabled}
      value={draft ?? String(Math.round(value * 100))}
      onFocus={(e) => {
        valueOnFocus.current = value;
        e.currentTarget.select();
      }}
      onChange={(e) => {
        const text = e.target.value;
        setDraft(text);
        const percent = Number(text);
        // Apply only complete, in-range numbers; blur settles the rest.
        if (text !== '' && percent >= min && percent <= 100) onChange(percent / 100);
      }}
      onBlur={() => {
        let final = value;
        if (draft !== null && draft !== '' && Number.isFinite(Number(draft))) {
          final = Math.max(min, Math.min(100, Number(draft))) / 100;
          onChange(final);
        }
        setDraft(null);
        if (final !== valueOnFocus.current) onCommit?.();
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur();
      }}
      className={className}
    />
  );
};

interface PercentInputProps extends Pick<PercentFieldProps, 'value' | 'min' | 'onChange'> {
  label: string;
}

/** Compact percentage field with its label, for the tool options bar. */
export const PercentInput: React.FC<PercentInputProps> = ({ label, ...field }) => (
  <label className="flex items-center space-x-1">
    <span>{label}:</span>
    <PercentField {...field} />
    <span>%</span>
  </label>
);
