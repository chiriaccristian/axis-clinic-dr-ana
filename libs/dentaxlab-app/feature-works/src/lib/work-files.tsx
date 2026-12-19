import { worksApi } from '@org/dentaxlab-app-data-access-auth';
import { errorText, t } from '@org/dentaxlab-app-util-i18n';
import type { WorkFile } from '@org/models';
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
} from 'react';
import { Notice } from './panel';
import { shrinkForUpload } from './photo-shrink';
import { errorCode, useAsync } from './use-async';
import { smallButton } from './work-editor';

const primaryButton =
  'min-h-[48px] cursor-pointer bg-wine px-5 text-[15px] text-ivory disabled:cursor-default disabled:opacity-50 sm:min-h-[44px]';

/** Day and time a file was added, in the lab's time zone. */
function formatAdded(iso: string): string {
  return new Intl.DateTimeFormat('ro-RO', {
    timeZone: 'Europe/Bucharest',
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(iso));
}

/**
 * Photos (impressions, models, shade) and PDFs the doctor sent with a work.
 * On a phone "Fă o poză" opens the camera; photos are shrunk before upload.
 * Links to the files last a few minutes: an image that fails to load
 * reloads the list once to get fresh ones.
 */
export function WorkFiles({
  workId,
  tenantId,
  onCountChange,
}: {
  workId: string;
  tenantId?: string;
  onCountChange?: (count: number) => void;
}) {
  const load = useCallback(
    () => worksApi.files(workId, tenantId),
    [workId, tenantId],
  );
  const [state, reload] = useAsync(load);
  const [progress, setProgress] = useState<{ done: number; total: number }>();
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<number | null>(null);
  const refreshed = useRef(false);
  const cameraInput = useRef<HTMLInputElement>(null);
  const pickerInput = useRef<HTMLInputElement>(null);

  const files = state.status === 'ready' ? state.data : [];
  const photos = files.filter((f) => f.kind === 'photo');
  const documents = files.filter((f) => f.kind === 'document');

  useEffect(() => {
    if (state.status === 'ready') onCountChange?.(state.data.length);
  }, [state, onCountChange]);

  const refreshLinks = () => {
    if (refreshed.current) return;
    refreshed.current = true;
    reload();
  };

  const upload = async (event: ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(event.target.files ?? []);
    event.target.value = '';
    if (picked.length === 0) return;
    setError(null);
    let failed: string | null = null;
    for (const [index, file] of picked.entries()) {
      setProgress({ done: index, total: picked.length });
      try {
        const { blob, contentType } = await shrinkForUpload(file);
        await worksApi.uploadFile(workId, blob, contentType, tenantId);
      } catch (err) {
        failed = errorCode(err);
        if (failed === 'work_files_full') break;
      }
    }
    setProgress(undefined);
    if (failed) setError(errorText(failed));
    refreshed.current = false;
    reload();
  };

  const remove = async (file: WorkFile) => {
    setError(null);
    try {
      await worksApi.deleteFile(workId, file.id, tenantId);
      setOpen(null);
      reload();
    } catch (err) {
      setError(errorText(errorCode(err)));
    }
  };

  const busy = progress !== undefined;
  return (
    <section
      aria-labelledby="work-files-title"
      className="grid gap-4 border border-line bg-ivory p-4 sm:p-6"
    >
      <div className="grid gap-1">
        <h2
          id="work-files-title"
          className="font-serif text-[22px] text-wine sm:text-[24px]"
        >
          {t('works.files.title')}
          {files.length > 0 && (
            <span className="ml-2 text-[15px] text-muted">
              ({files.length})
            </span>
          )}
        </h2>
        <p className="text-[14px] text-muted">{t('works.files.hint')}</p>
      </div>

      <div className="grid gap-2 sm:flex sm:flex-wrap">
        <button
          type="button"
          disabled={busy}
          onClick={() => cameraInput.current?.click()}
          className={`${primaryButton} sm:hidden`}
        >
          {t('works.files.camera')}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => pickerInput.current?.click()}
          className={smallButton}
        >
          {t('works.files.pick')}
        </button>
        <input
          ref={cameraInput}
          type="file"
          accept="image/*"
          capture="environment"
          onChange={(e) => void upload(e)}
          className="hidden"
          aria-label={t('works.files.camera')}
        />
        <input
          ref={pickerInput}
          type="file"
          accept="image/*,application/pdf"
          multiple
          onChange={(e) => void upload(e)}
          className="hidden"
          aria-label={t('works.files.pick')}
        />
      </div>

      {progress && (
        <p role="status" className="text-[14px] text-muted">
          {t('works.files.uploading', {
            n: progress.done + 1,
            total: progress.total,
          })}
        </p>
      )}
      {error && <Notice tone="error">{error}</Notice>}

      {state.status === 'loading' && (
        <p role="status" className="text-[14px] text-muted">
          {t('app.loading')}
        </p>
      )}
      {state.status === 'error' && (
        <Notice tone="error">{errorText(state.code)}</Notice>
      )}
      {state.status === 'ready' && files.length === 0 && (
        <p className="text-[14px] text-muted">{t('works.files.empty')}</p>
      )}

      {photos.length > 0 && (
        <ul className="grid grid-cols-3 gap-2 sm:grid-cols-5">
          {photos.map((file, index) => (
            <li key={file.id}>
              <button
                type="button"
                onClick={() => setOpen(index)}
                className="block aspect-square w-full cursor-pointer overflow-hidden border border-line bg-blush p-0"
                aria-label={t('works.files.openPhoto', { n: index + 1 })}
              >
                <img
                  src={file.url}
                  alt=""
                  loading="lazy"
                  onError={refreshLinks}
                  className="h-full w-full object-cover"
                />
              </button>
            </li>
          ))}
        </ul>
      )}

      {documents.length > 0 && (
        <ul className="grid gap-2">
          {documents.map((file, index) => (
            <li
              key={file.id}
              className="flex flex-wrap items-center justify-between gap-2 border border-line px-3 py-2"
            >
              <a
                href={file.url}
                target="_blank"
                rel="noreferrer"
                className="min-h-[44px] content-center text-[15px] text-wine underline"
              >
                {t('works.files.document', { n: index + 1 })}
              </a>
              <span className="text-[13px] text-muted">
                {t('works.files.addedBy', {
                  user: file.uploadedBy ?? '—',
                  when: formatAdded(file.createdAt),
                })}
              </span>
              {file.canDelete && (
                <DeleteButton onConfirm={() => remove(file)} />
              )}
            </li>
          ))}
        </ul>
      )}

      {open !== null && photos[open] && (
        <PhotoViewer
          photos={photos}
          index={open}
          onIndex={setOpen}
          onClose={() => setOpen(null)}
          onDelete={remove}
          onBrokenLink={refreshLinks}
        />
      )}
    </section>
  );
}

/** Asks once more before deleting: a file cannot be brought back from here. */
function DeleteButton({
  onConfirm,
  dark = false,
}: {
  onConfirm: () => Promise<void>;
  dark?: boolean;
}) {
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const button = dark
    ? 'min-h-[44px] cursor-pointer rounded-full border border-white/40 bg-transparent px-4 text-[15px] text-white disabled:opacity-50'
    : smallButton;
  if (!asking)
    return (
      <button type="button" onClick={() => setAsking(true)} className={button}>
        {t('works.files.delete')}
      </button>
    );
  return (
    <span className="flex flex-wrap items-center gap-2">
      <span className={dark ? 'text-[14px]' : 'text-[14px] text-ink'}>
        {t('works.files.deleteConfirm')}
      </span>
      <button
        type="button"
        disabled={busy}
        onClick={() => {
          setBusy(true);
          void onConfirm().finally(() => setBusy(false));
        }}
        className={button}
      >
        {t('works.files.deleteYes')}
      </button>
      <button type="button" onClick={() => setAsking(false)} className={button}>
        {t('works.form.cancel')}
      </button>
    </span>
  );
}

/** Full-screen photo with previous/next, who added it, and delete. */
function PhotoViewer({
  photos,
  index,
  onIndex,
  onClose,
  onDelete,
  onBrokenLink,
}: {
  photos: WorkFile[];
  index: number;
  onIndex: (index: number) => void;
  onClose: () => void;
  onDelete: (file: WorkFile) => Promise<void>;
  onBrokenLink: () => void;
}) {
  const photo = photos[index];
  const closeButton = useRef<HTMLButtonElement>(null);
  const roundButton =
    'min-h-[44px] min-w-[44px] cursor-pointer rounded-full border border-white/40 bg-transparent px-4 text-[15px] text-white disabled:opacity-40';

  useEffect(() => {
    closeButton.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
      if (event.key === 'ArrowLeft' && index > 0) onIndex(index - 1);
      if (event.key === 'ArrowRight' && index < photos.length - 1)
        onIndex(index + 1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [index, photos.length, onClose, onIndex]);

  if (!photo) return null;
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t('works.files.viewer', {
        n: index + 1,
        total: photos.length,
      })}
      className="fixed inset-0 z-[20] flex flex-col bg-black text-white"
    >
      <div className="flex items-center justify-between gap-3 px-4 pt-[calc(8px+env(safe-area-inset-top))] pb-2">
        <p className="text-[15px]">
          {index + 1} / {photos.length}
        </p>
        <button
          ref={closeButton}
          type="button"
          onClick={onClose}
          className={roundButton}
        >
          {t('scan.close')}
        </button>
      </div>
      <div className="relative flex min-h-0 flex-1 items-center justify-center">
        <img
          src={photo.url}
          alt={t('works.files.photoAlt', { n: index + 1 })}
          onError={onBrokenLink}
          className="max-h-full max-w-full object-contain"
        />
      </div>
      <div className="grid gap-3 px-4 pt-3 pb-[calc(16px+env(safe-area-inset-bottom))]">
        <p className="text-[14px] text-white/80">
          {t('works.files.addedBy', {
            user: photo.uploadedBy ?? '—',
            when: formatAdded(photo.createdAt),
          })}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={index === 0}
            onClick={() => onIndex(index - 1)}
            className={roundButton}
            aria-label={t('works.files.previous')}
          >
            ←
          </button>
          <button
            type="button"
            disabled={index === photos.length - 1}
            onClick={() => onIndex(index + 1)}
            className={roundButton}
            aria-label={t('works.files.next')}
          >
            →
          </button>
          <a
            href={photo.url}
            target="_blank"
            rel="noreferrer"
            className="min-h-[44px] content-center px-2 text-[15px] text-white underline"
          >
            {t('works.files.original')}
          </a>
          {photo.canDelete && (
            <DeleteButton dark onConfirm={() => onDelete(photo)} />
          )}
        </div>
      </div>
    </div>
  );
}
