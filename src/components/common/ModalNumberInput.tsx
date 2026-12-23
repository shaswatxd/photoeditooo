import React, { useCallback, useEffect, useState } from 'react';
import { selectOnFocus } from '../../utils/selectOnFocus';

export interface ModalNumberInputProps {
  value: number;
  min: number;
  max: number;
  step?: number;
  decimals?: number;
  disabled?: boolean;
  ariaLabel: string;
  onCommit: (next: number) => void;
  className?: string;
}

/**
 * Controlled numeric input that preserves in-progress typing drafts (e.g. "2." or partial multi-digit numbers)
 * while streaming valid in-range values for live preview and clamping on blur/Enter.
 */
export const ModalNumberInput: React.FC<ModalNumberInputProps> = ({
  value,
  min,
  max,
  step = 1,
  decimals = 0,
  disabled = false,
  ariaLabel,
  onCommit,
  className = 'w-14',
}) => {
  const formatVal = useCallback(
    (v: number) => (decimals > 0 ? v.toFixed(decimals) : String(Math.round(v))),
    [decimals]
  );

  const [focused, setFocused] = useState(false);
  const [draft, setDraft] = useState(() => formatVal(value));

  useEffect(() => {
    if (!focused) {
      setDraft(formatVal(value));
    }
  }, [value, focused, formatVal]);

  const clampAndRound = (raw: number) => {
    const clamped = Math.max(min, Math.min(max, raw));
    if (decimals > 0) {
      const factor = Math.pow(10, decimals);
      return Math.round(clamped * factor) / factor;
    }
    return Math.round(clamped);
  };

  const commitDraft = (text: string) => {
    const parsed = Number(text);
    if (!Number.isFinite(parsed) || text.trim() === '') {
      setDraft(formatVal(value));
      return;
    }
    const next = clampAndRound(parsed);
    onCommit(next);
    setDraft(formatVal(next));
  };

  return (
    <input
      {...selectOnFocus}
      type="number"
      min={min}
      max={max}
      step={step}
      disabled={disabled}
      aria-label={ariaLabel}
      value={focused ? draft : formatVal(value)}
      onFocus={(e) => {
        setFocused(true);
        setDraft(formatVal(value));
        selectOnFocus.onFocus(e);
      }}
      onChange={(e) => {
        const text = e.target.value;
        setDraft(text);
        const trimmed = text.trim();
        if (!trimmed || trimmed.endsWith('.')) return;
        const parsed = Number(trimmed);
        if (Number.isFinite(parsed) && parsed >= min && parsed <= max) {
          onCommit(clampAndRound(parsed));
        }
      }}
      onBlur={() => {
        setFocused(false);
        commitDraft(draft);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          const parsed = Number(draft.trim());
          const outOfRange = !Number.isFinite(parsed) || parsed < min || parsed > max;
          if (outOfRange) {
            e.stopPropagation();
            e.preventDefault();
            commitDraft(draft);
          }
        }
      }}
      className={`${className} bg-pea-darkest border border-pea-border px-1.5 py-0.5 text-center font-mono text-ui-xs text-pea-bright focus:outline-hidden disabled:opacity-50 disabled:cursor-not-allowed`}
    />
  );
};
