import { ApiError } from '@org/crm-data-access-auth';
import { errorText, t } from '@org/crm-util-i18n';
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
    >
      <h2 className="font-serif text-[28px] leading-tight">{title}</h2>
      <p className="mt-4 leading-[1.6] text-muted">{body}</p>
      {error && <Notice tone="error">{error}</Notice>}
      <div className="mt-6 flex justify-end gap-3">
        <button
          type="button"
          onClick={onCancel}
          disabled={busy}
          className="cursor-pointer border border-line bg-transparent px-5 py-3 text-[13px] text-wine"
        >
          {t('confirm.cancel')}
        </button>
        <Button variant="nav" onClick={() => void confirm()} disabled={busy}>
          {busy ? t('confirm.deleting') : t('confirm.delete')}
        </Button>
      </div>
    </Modal>
  );
}
