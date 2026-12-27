import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import type { ToastMessage } from '../types';

interface ToastProps {
  toast: ToastMessage | null;
  onDismiss: () => void;
}

export function Toast({ toast, onDismiss }: ToastProps) {
  if (!toast) return null;

  const toneClasses =
    toast.tone === 'error'
      ? 'bg-red-50 border-red-200 text-red-900'
      : toast.tone === 'info'
      ? 'bg-white border-slate-300 text-slate-900'
      : 'bg-[#0f172a] border-[#0f172a] text-white';

  const Icon =
    toast.tone === 'error'
      ? AlertCircle
      : toast.tone === 'info'
      ? Info
      : CheckCircle2;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-5 right-5 z-50 max-w-sm w-[calc(100vw-2.5rem)]"
    >
      <div
        className={`flex items-center justify-between gap-3 px-4 py-3 rounded-lg border shadow-sm text-sm font-medium ${toneClasses}`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <Icon
            className={`w-4 h-4 shrink-0 ${
              toast.tone === 'error'
                ? 'text-red-600'
                : toast.tone === 'info'
                ? 'text-slate-600'
                : 'text-amber-400'
            }`}
            aria-hidden="true"
          />
          <span className="truncate">{toast.text}</span>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss notification"
          className="p-1 rounded hover:opacity-75 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
