import { CircleAlert, CircleCheck, X } from 'lucide-react';
import { useEffect } from 'react';
import type { Toast } from '../hooks/usePoints';

export function ToastMessage({ toast, onDismiss }: { toast: Toast | null; onDismiss: () => void }) {
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(onDismiss, toast.tone === 'error' ? 6000 : 3000);
    return () => window.clearTimeout(timer);
  }, [toast, onDismiss]);

  return (
    <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-4 z-20 flex justify-center px-4">
      {toast && (
        <div
          className={`pointer-events-auto flex w-full max-w-md items-center gap-3 rounded-2xl py-2 pr-2 pl-4 text-sm font-semibold text-white shadow-lg ${
            toast.tone === 'error' ? 'bg-rose-700' : 'bg-slate-900'
          }`}
        >
          {toast.tone === 'error' ? (
            <CircleAlert className="size-5 shrink-0" aria-hidden />
          ) : (
            <CircleCheck className="size-5 shrink-0 text-emerald-400" aria-hidden />
          )}
          <p className="min-w-0 flex-1 break-words">{toast.message}</p>
          <button
            type="button"
            onClick={onDismiss}
            aria-label="알림 닫기"
            className="flex size-11 shrink-0 items-center justify-center rounded-xl hover:bg-white/15"
          >
            <X className="size-4" aria-hidden />
          </button>
        </div>
      )}
    </div>
  );
}
