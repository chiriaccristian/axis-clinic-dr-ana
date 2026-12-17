import { ApiError } from '@org/dentaxlab-app-data-access-auth';
import { errorText, t } from '@org/dentaxlab-app-util-i18n';
import { Button, Modal } from '@org/ui';
import { useState } from 'react';
import { Notice } from './panel';
import { errorCode } from './use-async';

/**
 * Asks before a permanent delete. `onConfirm` runs the delete; the dialog
 * stays open with the error if it fails, and closes through `onDone` when it
 * succeeds (or when the item was already gone).
 */
export function ConfirmDeleteDialog({
  title,
  body,
  onConfirm,
  onCancel,
  onDone,
}: {
  title: string;
  body: string;
  onConfirm: () => Promise<void>;
  onCancel: () => void;
  onDone: () => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const confirm = async () => {
    setError(null);
    setBusy(true);
    try {
      await onConfirm();
      onDone();
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) {
        onDone();
        return;
      }
      setError(errorText(errorCode(err)));
      setBusy(false);
    }
  };

  return (
    <Modal
      label={title}
      onClose={busy ? () => undefined : onCancel}
      closeLabel={t('confirm.close')}
      // Important modifiers: the shared Modal sets p-10, too roomy on phones.
      className="p-6! pt-10! sm:p-10!"
    >
      <h2 className="pr-6 font-serif text-[26px] leading-tight sm:text-[28px]">
        {title}
      </h2>
      <p className="mt-4 leading-[1.6] break-words text-muted">{body}</p>
      {error && <Notice tone="error">{error}</Notice>}
      {/* Phones: full-width stacked buttons, easy to hit with a thumb. */}
      <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:justify-end">
        <button
          type="button"
          onClick={onCancel}
          disabled={busy}
          className="min-h-[48px] cursor-pointer border border-line bg-transparent px-5 text-[14px] text-wine sm:min-h-[44px] sm:text-[13px]"
        >
          {t('confirm.cancel')}
        </button>
        <Button
          variant="nav"
          onClick={() => void confirm()}
          disabled={busy}
          className="min-h-[48px] sm:min-h-[44px]"
        >
          {busy ? t('confirm.deleting') : t('confirm.delete')}
        </Button>
      </div>
    </Modal>
  );
}
