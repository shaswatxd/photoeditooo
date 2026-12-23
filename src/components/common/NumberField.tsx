import React, { useRef, useState } from 'react';
import { selectOnFocus } from '../../utils/selectOnFocus';

interface NumberFieldProps
  extends Omit<React.ComponentProps<'input'>, 'type' | 'value' | 'min' | 'max' | 'onChange' | 'onFocus' | 'onBlur' | 'onKeyDown'> {
  value: number;
  min?: number;
  max?: number;
  onChange: (value: number) => void;
  /** Called when the field is left or Enter is pressed, if the value has changed since. */
  onCommit?: () => void;
}

/**
 * A number field that can be cleared and typed in freely. The typed text is kept as a
 * draft: only complete numbers within the limits are applied while typing, so "", "-"
 * or the first digit of a longer number changes nothing. Leaving the field or pressing
 * Enter brings a number outside the limits to the nearest one allowed.
 */
export const NumberField: React.FC<NumberFieldProps> = ({
  value,
  min = -Infinity,
  max = Infinity,
  onChange,
  onCommit,
  ...input
}) => {
  const [draft, setDraft] = useState<string | null>(null);
  const committed = useRef(value);

  const settle = () => {
    let final = value;
    if (draft !== null && draft !== '') {
      final = Math.max(min, Math.min(max, Number(draft)));
      if (final !== value) onChange(final);
    }
    setDraft(null);
    if (final !== committed.current) {
      committed.current = final;
      onCommit?.();
    }
  };

  return (
    <input
      {...input}
      {...selectOnFocus}
      type="number"
      min={Number.isFinite(min) ? min : undefined}
      max={Number.isFinite(max) ? max : undefined}
      value={draft ?? String(value)}
      onFocus={(e) => {
        committed.current = value;
        selectOnFocus.onFocus(e);
      }}
      onChange={(e) => {
        const text = e.target.value;
        setDraft(text);
        const number = Number(text);
        if (text !== '' && number >= min && number <= max) onChange(number);
      }}
      onBlur={settle}
      onKeyDown={(e) => {
        if (e.key !== 'Enter') return;
        // In a form, Enter also submits it, which needs the field to keep the focus.
        if (e.currentTarget.form) settle();
        else e.currentTarget.blur();
      }}
    />
  );
};
