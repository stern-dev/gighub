import { Check, AlertTriangle, Info, X } from 'lucide-react';

export type ToastTone = 'success' | 'warning' | 'info';

export interface ToastMessage {
  id: string;
  text: string;
  tone: ToastTone;
  actionLabel?: string;
  onAction?: () => void;
}

interface ToastStackProps {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}

export function ToastStack({ toasts, onDismiss }: ToastStackProps) {
  if (toasts.length === 0) return null;

  return (
    <div
      className="fixed bottom-20 right-4 z-50 flex flex-col gap-2 md:bottom-5 md:right-5 max-w-sm w-[calc(100vw-2rem)] pointer-events-none"
      role="status"
      aria-live="polite"
    >
      {toasts.map((t) => (
        <div
          key={t.id}
          className="pointer-events-auto glass-panel-strong flex items-center gap-3 rounded-lg px-3.5 py-2.5 text-sm text-[#F8FAFC] transition-all duration-150"
        >
          {t.tone === 'success' && (
            <Check className="h-4 w-4 shrink-0 text-[#34D399]" aria-hidden="true" />
          )}
          {t.tone === 'warning' && (
            <AlertTriangle className="h-4 w-4 shrink-0 text-[#F59E0B]" aria-hidden="true" />
          )}
          {t.tone === 'info' && (
            <Info className="h-4 w-4 shrink-0 text-[#94A3B8]" aria-hidden="true" />
          )}
          <span className="flex-1 text-[13px] leading-snug">{t.text}</span>
          {t.actionLabel && t.onAction && (
            <button
              type="button"
              onClick={() => {
                t.onAction?.();
                onDismiss(t.id);
              }}
              className="btn-press whitespace-nowrap shrink-0 text-xs font-semibold text-[#34D399] hover:text-[#6EE7B7] px-1.5 py-1 rounded"
            >
              {t.actionLabel}
            </button>
          )}
          <button
            type="button"
            onClick={() => onDismiss(t.id)}
            aria-label="Dismiss notification"
            className="shrink-0 text-[#64748B] hover:text-[#F8FAFC] p-0.5 rounded"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
}
