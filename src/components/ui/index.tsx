import React, { useEffect, useRef } from 'react';
import { X } from 'lucide-react';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'sm' | 'md';
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ variant = 'secondary', size = 'md', className = '', type = 'button', ...rest }, ref) => {
    const variantClasses = {
      primary: 'bg-pea-accent hover:bg-pea-accentHover text-white border border-transparent',
      secondary: 'bg-pea-hover hover:bg-pea-active text-pea-bright border border-pea-border',
      ghost: 'bg-transparent hover:bg-pea-hover text-pea-text hover:text-pea-bright border border-transparent',
      danger: 'bg-pea-danger/90 hover:bg-pea-danger text-white border border-transparent',
    }[variant];

    const sizeClasses = {
      sm: 'px-2.5 py-1 text-ui-xs',
      md: 'px-3 py-1.5 text-ui-sm',
    }[size];

    return (
      <button
        ref={ref}
        type={type}
        className={`inline-flex items-center justify-center gap-1.5 rounded-xs font-medium transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${variantClasses} ${sizeClasses} ${className}`}
        {...rest}
      />
    );
  }
);
Button.displayName = 'Button';

export interface IconButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
  active?: boolean;
}

export const IconButton = React.forwardRef<HTMLButtonElement, IconButtonProps>(
  ({ label, active = false, className = '', type = 'button', title, ...rest }, ref) => (
    <button
      ref={ref}
      type={type}
      aria-label={label}
      title={title ?? label}
      className={`inline-flex items-center justify-center p-1.5 rounded-xs transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
        active
          ? 'bg-pea-accent text-white'
          : 'text-pea-text hover:text-pea-bright hover:bg-pea-hover'
      } ${className}`}
      {...rest}
    />
  )
);
IconButton.displayName = 'IconButton';

export interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: React.ReactNode;
  titleId: string;
  maxWidthClass?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export const Modal: React.FC<ModalProps> = ({
  open,
  onClose,
  title,
  titleId,
  maxWidthClass = 'max-w-md',
  children,
  footer,
}) => {
  const dialogRef = useRef<HTMLDivElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;

    previousFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const container = dialogRef.current;
    if (container) {
      const firstFocusable = container.querySelector<HTMLElement>(FOCUSABLE_SELECTOR);
      firstFocusable?.focus();
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
        return;
      }
      if (e.key === 'Tab' && dialogRef.current) {
        const focusables = Array.from(dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR));
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      previousFocusRef.current?.focus();
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 bg-black/75 backdrop-blur-xs flex items-center justify-center z-modal p-4 select-none"
      onClick={onClose}
      role="presentation"
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={`bg-pea-panel border border-pea-border rounded-sm shadow-modal w-full ${maxWidthClass} max-h-[90dvh] flex flex-col overflow-hidden text-pea-bright`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-pea-border bg-pea-darker shrink-0">
          <div id={titleId} className="text-ui-md font-semibold text-pea-bright flex items-center gap-2">
            {title}
          </div>
          <IconButton label="Close dialog" onClick={onClose}>
            <X size={16} />
          </IconButton>
        </div>

        <div className="p-4 overflow-y-auto flex-1 min-h-0">{children}</div>

        {footer && (
          <div className="px-4 py-3 border-t border-pea-border bg-pea-darker flex items-center justify-end gap-2 shrink-0">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
};

export interface FieldProps {
  label: string;
  htmlFor?: string;
  hint?: string;
  error?: string;
  children: React.ReactNode;
}

export const Field: React.FC<FieldProps> = ({ label, htmlFor, hint, error, children }) => (
  <div className="space-y-1">
    <label htmlFor={htmlFor} className="block text-ui-sm font-medium text-pea-bright">
      {label}
    </label>
    {children}
    {error ? (
      <p className="text-ui-xs text-pea-danger" role="alert">
        {error}
      </p>
    ) : hint ? (
      <p className="text-ui-xs text-pea-muted">{hint}</p>
    ) : null}
  </div>
);

export interface SliderProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label: string;
  valueLabel?: string;
}

export const Slider: React.FC<SliderProps> = ({ label, valueLabel, id, className = '', ...rest }) => (
  <div className={`space-y-1 ${className}`}>
    <div className="flex items-center justify-between text-ui-xs">
      <label htmlFor={id} className="text-pea-text font-medium">
        {label}
      </label>
      {valueLabel && <span className="font-mono text-pea-bright">{valueLabel}</span>}
    </div>
    <input
      id={id}
      type="range"
      aria-label={label}
      className="w-full accent-pea-accent cursor-pointer"
      {...rest}
    />
  </div>
);

export interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
}

export const Select: React.FC<SelectProps> = ({ label, className = '', children, ...rest }) => (
  <select
    aria-label={label}
    className={`bg-pea-darkest border border-pea-border rounded-xs px-2 py-1 text-ui-sm text-pea-bright cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${className}`}
    {...rest}
  >
    {children}
  </select>
);

export interface TooltipProps {
  content: string;
  children: React.ReactElement;
}

export const Tooltip: React.FC<TooltipProps> = ({ content, children }) =>
  React.cloneElement(children, {
    title: content,
    'aria-label': children.props['aria-label'] ?? content,
  });
