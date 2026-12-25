import React, { useState, useEffect } from 'react';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';

export interface ToastItem {
  id: string;
  message: string;
  type: 'info' | 'success' | 'error' | 'warn';
}

type ToastListener = (toasts: ToastItem[]) => void;

let toastsList: ToastItem[] = [];
const listeners: Set<ToastListener> = new Set();

export const notify = (
  message: string,
  type: 'info' | 'success' | 'error' | 'warn' = 'info',
  duration = 3200
) => {
  const id = 'toast_' + Math.random().toString(36).substring(2, 9);
  const newToast: ToastItem = { id, message, type };
  toastsList = [...toastsList, newToast];
  listeners.forEach((fn) => fn(toastsList));

  setTimeout(() => {
    toastsList = toastsList.filter((t) => t.id !== id);
    listeners.forEach((fn) => fn(toastsList));
  }, duration);
};

/** Trim used to report success even when nothing was trimmed. */
export const notifyTrimResult = (result: 'trimmed' | 'unchanged' | 'empty') => {
  if (result === 'trimmed') notify('Trimmed transparent canvas borders', 'success');
  else if (result === 'unchanged') notify('Nothing to trim: there are no transparent borders', 'info');
  else notify('Nothing to trim: the canvas is empty', 'info');
};

export const ToastContainer: React.FC = () => {
  const [toasts, setToasts] = useState<ToastItem[]>(toastsList);

  useEffect(() => {
    const handleChange = (list: ToastItem[]) => setToasts([...list]);
    listeners.add(handleChange);
    return () => {
      listeners.delete(handleChange);
    };
  }, []);

  if (toasts.length === 0) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed max-md:bottom-[calc(9.5rem+env(safe-area-inset-bottom))] left-3 right-3 sm:left-auto sm:right-3 md:bottom-8 md:right-[17rem] z-toast flex flex-col items-stretch sm:items-end space-y-2 pointer-events-none select-none"
    >
      {toasts.map((toast) => {
        const isSuccess = toast.type === 'success';
        const isError = toast.type === 'error';
        const isWarn = toast.type === 'warn';

        return (
          <div
            key={toast.id}
            role={isError ? 'alert' : undefined}
            className={`pointer-events-auto flex items-center space-x-2.5 px-3.5 py-2.5 rounded-lg shadow-popover border text-xs max-w-sm backdrop-blur-sm transition-all duration-200 animate-toast-in ${
              isSuccess
                ? 'bg-pea-panel border-emerald-500/50 text-emerald-200'
                : isError
                ? 'bg-pea-panel border-red-500/50 text-red-200'
                : isWarn
                ? 'bg-pea-panel border-amber-500/50 text-amber-200'
                : 'bg-pea-panel border-pea-accent/50 text-pea-bright'
            }`}
          >
            {isSuccess && <CheckCircle2 size={15} className="text-emerald-400 shrink-0" />}
            {isError && <AlertCircle size={15} className="text-red-400 shrink-0" />}
            {isWarn && <AlertCircle size={15} className="text-amber-400 shrink-0" />}
            {!isSuccess && !isError && !isWarn && <Info size={15} className="text-pea-accent shrink-0" />}

            <span className="flex-1 font-sans">{toast.message}</span>

            <button
              type="button"
              aria-label="Dismiss notification"
              onClick={() => {
                toastsList = toastsList.filter((t) => t.id !== toast.id);
                listeners.forEach((fn) => fn(toastsList));
              }}
              className="text-pea-muted hover:text-pea-bright p-0.5 cursor-pointer"
            >
              <X size={12} />
            </button>
          </div>
        );
      })}
    </div>
  );
};
