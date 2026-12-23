import React from 'react';
import { NumberField } from '../common/NumberField';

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

/** The percentage field alone, without label or % sign. */
export const PercentField: React.FC<PercentFieldProps> = ({
  value,
  onChange,
  ariaLabel,
  className = 'w-11 bg-pea-darkest border border-pea-border px-1 py-0.5 text-pea-bright font-mono text-xs text-right',
  ...field
}) => (
  <NumberField
    {...field}
    inputMode="numeric"
    max={100}
    aria-label={ariaLabel}
    value={Math.round(value * 100)}
    onChange={(percent) => onChange(percent / 100)}
    className={className}
  />
);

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
