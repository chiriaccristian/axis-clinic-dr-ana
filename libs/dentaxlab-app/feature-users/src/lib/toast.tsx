import { t } from '@org/dentaxlab-app-util-i18n';
import { useEffect } from 'react';

export interface ToastMessage {
  tone: 'success' | 'error';
  text: string;
}

const AUTO_CLOSE_MS = 6000;

/**
 * A short message floating above the page. Phones: above the bottom tab bar and the quick-actions button;
 * wider screens: bottom right. Closes by itself, or with the close button.
 */
export function Toast({
  toast,
  onClose,
}: {
  toast: ToastMessage | null;
  onClose: () => void;
}) {
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(onClose, AUTO_CLOSE_MS);
    return () => window.clearTimeout(timer);
  }, [toast, onClose]);

  if (!toast) return null;
  const error = toast.tone === 'error';
  return (
    <div
      role={error ? 'alert' : 'status'}
      className={`fixed inset-x-4 bottom-[calc(144px+env(safe-area-inset-bottom))] z-[8] flex items-start gap-3 border px-4 py-3 text-[15px] shadow-lg sm:inset-x-auto sm:right-6 sm:bottom-6 sm:max-w-[420px] ${
        error
          ? 'rounded-xl border-danger bg-ivory text-danger'
          : 'rounded-xl border-success bg-ivory text-ink'
      }`}
    >
      <span aria-hidden="true" className="mt-[1px] font-bold">
        {error ? '!' : '✓'}
      </span>
      <span className="flex-1">{toast.text}</span>
      <button
        type="button"
        onClick={onClose}
        aria-label={t('toast.close')}
        className="-my-2 -mr-2 flex min-h-[44px] min-w-[44px] items-center justify-center text-[20px] leading-none"
      >
        ×
      </button>
    </div>
  );
}
