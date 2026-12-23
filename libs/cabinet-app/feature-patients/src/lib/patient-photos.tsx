import { photosApi } from '@org/cabinet-app-data-access';
import { formatShortDate, formatTime, t } from '@org/cabinet-app-util-i18n';
import { PHOTO_TYPES, type PatientPhoto } from '@org/cabinet-models';
import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { Link } from 'react-router-dom';
import { PhotoCompare } from './photo-compare';
import { shrinkForUpload } from './photo-shrink';
import { codeOf, ErrorNote, primaryButton, secondaryButton } from './shared';

type Load =
  | { status: 'loading' }
  | { status: 'error'; code: string }
  | { status: 'ready'; photos: PatientPhoto[] };

const allowed = (type: string) =>
  (PHOTO_TYPES as readonly string[]).includes(type);

/**
 * The photos section of a patient record: take or pick photos (shrunk in
 * the browser, location data removed), see them, delete them. Without the
 * paper consent date, nothing can be added.
 */
export function PatientPhotos({
  patientId,
  hasConsent,
}: {
  patientId: string;
  hasConsent: boolean;
}) {
  const [state, setState] = useState<Load>({ status: 'loading' });
  const [progress, setProgress] = useState<{ done: number; total: number }>();
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);
  // Photos picked for a comparison; null when not picking.
  const [picked, setPicked] = useState<string[] | null>(null);
  const camera = useRef<HTMLInputElement>(null);
  const gallery = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let live = true;
    photosApi
      .list(patientId)
      .then((photos) => live && setState({ status: 'ready', photos }))
      .catch(
        (err: unknown) =>
          live && setState({ status: 'error', code: codeOf(err) }),
      );
    return () => {
      live = false;
    };
  }, [patientId]);

  async function add(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);
    event.target.value = '';
    if (files.length === 0) return;
    setError(null);
    const added: PatientPhoto[] = [];
    for (const [index, file] of files.entries()) {
      setProgress({ done: index, total: files.length });
      try {
        const { blob, contentType } = await shrinkForUpload(file);
        if (!allowed(contentType)) {
          setError('invalid_photo_type');
          continue;
        }
        added.push(await photosApi.upload(patientId, blob, contentType));
      } catch (err) {
        setError(codeOf(err));
      }
    }
    setProgress(undefined);
    setState((current) =>
      current.status === 'ready'
        ? { status: 'ready', photos: [...added.reverse(), ...current.photos] }
        : current,
    );
  }

  function remove(id: string) {
    setError(null);
    photosApi
      .remove(patientId, id)
      .then(() =>
        setState((current) =>
          current.status === 'ready'
            ? {
                status: 'ready',
                photos: current.photos.filter((p) => p.id !== id),
              }
            : current,
        ),
      )
      .catch((err: unknown) => setError(codeOf(err)))
      .finally(() => setConfirming(null));
  }

  const busy = progress !== undefined;
  const photos = state.status === 'ready' ? state.photos : [];
  const pair =
    picked?.length === 2 ? photos.filter((p) => picked.includes(p.id)) : [];

  function pick(id: string) {
    setPicked((current) => {
      const list = current ?? [];
      if (list.includes(id)) return list.filter((x) => x !== id);
      return list.length < 2 ? [...list, id] : list;
    });
  }

  return (
    <section className="mt-8" aria-labelledby="photos-title">
      <h2 id="photos-title" className="font-serif text-[24px] text-wine">
        {t('photos.title')}
      </h2>
      {!hasConsent ? (
        <p className="mt-3 rounded-2xl border border-line bg-ivory p-4 text-ink">
          {t('photos.needConsent')}{' '}
          <Link
            to={`/patients/${patientId}/edit`}
            className="text-wine underline"
          >
            {t('patients.edit')}
          </Link>
        </p>
      ) : (
        <div className="mt-3 flex flex-wrap gap-3">
          <button
            type="button"
            className={`${primaryButton} flex-1 sm:flex-none`}
            disabled={busy}
            onClick={() => camera.current?.click()}
          >
            {t('photos.take')}
          </button>
          <button
            type="button"
            className={`${secondaryButton} flex-1 sm:flex-none`}
            disabled={busy}
            onClick={() => gallery.current?.click()}
          >
            {t('photos.pick')}
          </button>
          <input
            ref={camera}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            aria-label={t('photos.take')}
            onChange={add}
          />
          <input
            ref={gallery}
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            aria-label={t('photos.pick')}
            onChange={add}
          />
        </div>
      )}
      {progress && (
        <p className="mt-3 text-muted" role="status">
          {t('photos.uploading', {
            current: progress.done + 1,
            total: progress.total,
          })}
        </p>
      )}
      <div className="mt-3">
        <ErrorNote code={error} />
      </div>

      {photos.length >= 2 &&
        (picked === null ? (
          <button
            type="button"
            className={`${secondaryButton} mt-1`}
            onClick={() => setPicked([])}
          >
            {t('photos.compare')}
          </button>
        ) : (
          pair.length < 2 && (
            <p className="mt-1 flex items-center gap-3 text-ink">
              {t('photos.compareHint')}
              <button
                type="button"
                className="min-h-[44px] px-2 text-wine underline"
                onClick={() => setPicked(null)}
              >
                {t('photos.cancelCompare')}
              </button>
            </p>
          )
        ))}
      {pair.length === 2 && (
        <PhotoCompare
          photos={[pair[0], pair[1]]}
          onClose={() => setPicked(null)}
        />
      )}

      {state.status === 'loading' && (
        <p className="mt-3 text-muted">{t('patients.loading')}</p>
      )}
      {state.status === 'error' && <ErrorNote code={state.code} />}
      {state.status === 'ready' &&
        (state.photos.length === 0 ? (
          <p className="mt-3 text-muted">{t('photos.empty')}</p>
        ) : (
          <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {state.photos.map((photo) => {
              const when = `${formatShortDate(photo.takenAt)}, ${formatTime(photo.takenAt)}`;
              const image = (
                <img
                  src={photo.url}
                  alt={t('photos.alt', { when })}
                  loading="lazy"
                  className="aspect-square w-full object-cover"
                />
              );
              return (
                <li
                  key={photo.id}
                  className="overflow-hidden rounded-2xl border border-line bg-white"
                >
                  {picked === null ? (
                    <a
                      href={photo.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={t('photos.open', { when })}
                    >
                      {image}
                    </a>
                  ) : (
                    <button
                      type="button"
                      aria-pressed={picked.includes(photo.id)}
                      aria-label={t('photos.select', { when })}
                      onClick={() => pick(photo.id)}
                      className={`block w-full ${picked.includes(photo.id) ? 'outline outline-4 -outline-offset-4 outline-wine' : ''}`}
                    >
                      {image}
                    </button>
                  )}
                  <div className="flex items-center justify-between gap-2 px-3 py-1">
                    <span className="text-[14px] text-muted">{when}</span>
                    {confirming === photo.id ? (
                      <span className="flex gap-1">
                        <button
                          type="button"
                          className="min-h-[44px] px-2 font-semibold text-wine"
                          onClick={() => remove(photo.id)}
                        >
                          {t('money.delete')}
                        </button>
                        <button
                          type="button"
                          className="min-h-[44px] px-2 text-ink"
                          onClick={() => setConfirming(null)}
                        >
                          {t('money.keep')}
                        </button>
                      </span>
                    ) : (
                      <button
                        type="button"
                        className="min-h-[44px] px-2 text-[14px] text-muted underline"
                        aria-label={t('photos.delete', { when })}
                        onClick={() => setConfirming(photo.id)}
                      >
                        {t('money.delete')}
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        ))}
    </section>
  );
}
