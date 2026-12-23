import React, { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'sm' | 'md';
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ variant = 'secondary', size = 'md', className = '', type = 'button', ...rest }, ref) => {
    const variantClasses = {
      primary:
        'bg-pea-accent hover:bg-pea-accentHover text-white border border-pea-accentHover shadow-[inset_0_1px_0_rgba(255,255,255,0.14),0_1px_2px_rgba(0,0,0,0.4)]',
      secondary: 'bg-pea-hover hover:bg-pea-active text-pea-bright border border-pea-border hover:border-pea-active',
      ghost: 'bg-transparent hover:bg-pea-hover text-pea-text hover:text-pea-bright border border-transparent',
      danger: 'bg-[#3a1d22] hover:bg-pea-danger text-[#ff9a9a] hover:text-white border border-[#5c2a31] hover:border-[#c93232]',
    }[variant];

    const sizeClasses = {
      sm: 'px-3 py-1 text-ui-xs',
      md: 'px-4 py-2 text-ui-base',
    }[size];

    return (
      <button
        ref={ref}
        type={type}
        className={`inline-flex items-center justify-center gap-1.5 rounded-[9px] font-semibold transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${variantClasses} ${sizeClasses} ${className}`}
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
      className={`inline-flex items-center justify-center p-1.5 rounded-md transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
        active
          ? 'bg-[#243455] text-[#cfe0ff] ring-1 ring-[#35538c]'
          : 'text-pea-muted hover:text-pea-bright hover:bg-pea-hover'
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
  /** Draw above every other dialog, for a confirmation another dialog asked for. */
  stacked?: boolean;
}

/**
 * True when live-preview windows dock beside the canvas (wide screens, see
 * `.preview-dock`). There the photo is not covered, so a click on it must not
 * cancel the window: only Cancel, Esc or × do.
 */
export function previewDocked(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia('(min-width: 768px)').matches
    : false;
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
  stacked = false,
}) => {
  const dialogRef = useRef<HTMLDivElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  // Callers often pass a new function on every render. The focus effect below must
  // not run again for that, or each typed letter would move focus out of the field.
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);
  // Keep the dialog mounted briefly after `open` flips to false so it can animate out.
  const [mounted, setMounted] = useState(open);
  if (open && !mounted) setMounted(true);

  useEffect(() => {
    if (open) return;
    if (typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setMounted(false);
      return;
    }
    const id = window.setTimeout(() => setMounted(false), 140);
    return () => window.clearTimeout(id);
  }, [open]);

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
        // Tells a dialog underneath (EscapeToCancel) that this Escape is taken.
        e.preventDefault();
        onCloseRef.current();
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
  }, [open]);

  if (!open && !mounted) return null;
  const exiting = !open;

  return (
    <div
      className={`fixed inset-0 bg-black/70 backdrop-blur-xs flex items-center justify-center ${stacked ? 'z-confirm' : 'z-modal'} p-4 select-none ${
        exiting ? 'animate-backdrop-exit pointer-events-none' : 'animate-backdrop-enter'
      }`}
      onClick={onClose}
      role="presentation"
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={`bg-pea-panel border border-pea-border rounded-sm shadow-modal w-full ${maxWidthClass} max-h-[90dvh] flex flex-col overflow-hidden text-pea-bright ${
          exiting ? 'animate-modal-exit' : 'animate-modal-enter'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Same header as the editor's hand-built dialogs (Export, Filter gallery, Curves…) */}
        <div className="flex items-center justify-between px-4 py-2.5 bg-pea-darker border-b border-pea-border shrink-0">
          <div id={titleId} className="text-xs font-semibold text-pea-bright flex items-center gap-2">
            {title}
          </div>
          <button
            type="button"
            aria-label="Close dialog"
            onClick={onClose}
            className="text-pea-text hover:text-pea-bright p-1 rounded-xs hover:bg-pea-panel cursor-pointer transition-colors"
          >
            <X size={15} />
          </button>
        </div>

        <div className="px-5 py-4 overflow-y-auto flex-1 min-h-0">{children}</div>

        {footer && (
          <div className="px-5 py-3.5 border-t border-pea-border bg-pea-darker flex items-center justify-end gap-2.5 shrink-0">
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
  children: React.ReactElement<React.HTMLAttributes<HTMLElement>>;
}

export const Tooltip: React.FC<TooltipProps> = ({ content, children }) =>
  React.cloneElement(children, {
    title: content,
    'aria-label': children.props['aria-label'] ?? content,
  });
