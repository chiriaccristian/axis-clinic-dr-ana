import {
  consentsApi,
  type RecommendationsInfo,
} from '@org/cabinet-app-data-access';
import { formatShortDate, t } from '@org/cabinet-app-util-i18n';
import {
  isRecommendationImageType,
  MAX_RECOMMENDATION_IMAGE_BYTES,
  type ConsentTemplate,
} from '@org/cabinet-models';
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
} from 'react';
import { FormError } from './form-parts';
import { codeOf } from './use-list';

type Load =
  | { status: 'loading' }
  | { status: 'error'; code: string }
  | { status: 'ready'; info: RecommendationsInfo };

/**
 * A form's recommendations sheet: the practice's designed page, sent
 * filled in with the signed forms. The form's file says where the details
 * go; the picture is uploaded here, one per form.
 */
export function RecommendationSheet({ form }: { form: ConsentTemplate }) {
  const [state, setState] = useState<Load>({ status: 'loading' });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const load = useCallback(() => {
    let live = true;
    consentsApi
      .recommendations(form.id)
      .then((info) => live && setState({ status: 'ready', info }))
      .catch(
        (err: unknown) =>
          live && setState({ status: 'error', code: codeOf(err) }),
      );
    return () => {
      live = false;
    };
  }, [form.id]);

  useEffect(() => load(), [load]);

  function run(action: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    return action()
      .then(() => load())
      .catch((err: unknown) => setError(codeOf(err)))
      .finally(() => setBusy(false));
  }

  function choose(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!isRecommendationImageType(file.type))
      return setError('invalid_image_type');
    if (file.size > MAX_RECOMMENDATION_IMAGE_BYTES)
      return setError('invalid_image_size');
    void run(() => consentsApi.uploadRecommendationImage(form.id, file));
  }

  if (state.status === 'loading') return null;
  if (state.status === 'error') return <FormError code={state.code} />;
  const { layout, image } = state.info;
  const link = 'min-h-[44px] px-2 text-wine underline disabled:opacity-60';

  return (
    <div className="mt-3 border-t border-line pt-3">
      <input
        ref={input}
        type="file"
        accept="image/jpeg,image/png"
        aria-label={t('settings.consents.sheetFile', { name: form.name })}
        className="sr-only"
        onChange={choose}
      />
      <div className="flex flex-wrap items-center gap-3">
        {image && (
          <img
            src={`${consentsApi.recommendationImageUrl(form.id)}?v=${encodeURIComponent(image.updatedAt)}`}
            alt={t('settings.consents.sheetPreview', { name: form.name })}
            className="h-24 w-auto rounded-lg border border-line bg-white"
          />
        )}
        <p className="min-w-0 flex-1 text-[15px] text-muted">
          <span className="font-medium text-ink">
            {t('settings.consents.sheet')}
          </span>
          {': '}
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[14px] font-semibold ${
              image ? 'bg-ok-soft text-ok' : 'bg-warn-soft text-warn'
            }`}
          >
            <span
              aria-hidden="true"
              className="h-2 w-2 rounded-full bg-current"
            />
            {image
              ? t('settings.consents.sheetOn', {
                  date: formatShortDate(image.updatedAt),
                })
              : t('settings.consents.sheetNone')}
          </span>
        </p>
        <button
          type="button"
          disabled={busy}
          onClick={() => input.current?.click()}
          aria-label={t('settings.consents.sheetUploadItem', {
            name: form.name,
          })}
          className={link}
        >
          {t(
            image
              ? 'settings.consents.sheetReplace'
              : 'settings.consents.sheetUpload',
          )}
        </button>
        {image && (
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              void run(() => consentsApi.removeRecommendationImage(form.id))
            }
            aria-label={t('settings.consents.sheetRemoveItem', {
              name: form.name,
            })}
            className={link}
          >
            {t('settings.consents.sheetRemove')}
          </button>
        )}
      </div>
      {!layout && (
        <p className="mt-2 text-[15px] text-muted">
          {t('settings.consents.sheetNoLayout')}
        </p>
      )}
      <FormError code={error} />
    </div>
  );
}
