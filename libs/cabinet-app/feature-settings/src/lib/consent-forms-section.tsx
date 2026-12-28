import { consentsApi } from '@org/cabinet-app-data-access';
import { formatShortDate, t } from '@org/cabinet-app-util-i18n';
import { useRef, useState, type ChangeEvent } from 'react';
import { FormError, InactiveBadge, ListStatus, Section } from './form-parts';
import { RecommendationSheet } from './recommendation-sheet';
import { codeOf, useList } from './use-list';

/** Reads a chosen file as JSON; null when it is not JSON. */
function readJson(file: File): Promise<unknown> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        resolve(JSON.parse(String(reader.result)) as unknown);
      } catch {
        resolve(null);
      }
    };
    reader.onerror = () => resolve(null);
    reader.readAsText(file);
  });
}

/**
 * The practice's consent forms: imported from a form file, listed with
 * their version, hidden from new consents when no longer used.
 */
export function ConsentFormsSection() {
  const { state, reload } = useList(consentsApi.templates);
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [imported, setImported] = useState<string | null>(null);

  function run(action: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    setImported(null);
    return action()
      .then(() => reload())
      .catch((err: unknown) => setError(codeOf(err)))
      .finally(() => setBusy(false));
  }

  async function choose(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    const json = await readJson(file);
    if (json === null) return setError('invalid_template_file');
    void run(async () => {
      const saved = await consentsApi.importTemplate(json);
      setImported(
        t('settings.consents.imported', {
          name: saved.name,
          version: String(saved.version),
        }),
      );
    });
  }

  return (
    <Section
      title={t('settings.consents.title')}
      addLabel={t('settings.consents.import')}
      onAdd={busy ? undefined : () => input.current?.click()}
    >
      <input
        ref={input}
        type="file"
        accept="application/json,.json"
        aria-label={t('settings.consents.file')}
        className="sr-only"
        onChange={(e) => void choose(e)}
      />
      <p className="text-[15px] text-muted">{t('settings.consents.intro')}</p>
      <FormError code={error} />
      {imported && (
        <p role="status" className="text-ok">
          {imported}
        </p>
      )}
      {state.status !== 'ready' ? (
        <ListStatus
          status={state.status}
          code={state.status === 'error' ? state.code : undefined}
        />
      ) : state.items.length === 0 ? (
        <p className="text-muted">{t('settings.consents.empty')}</p>
      ) : (
        <ul className="space-y-3">
          {state.items.map((form) => (
            <li
              key={form.id}
              className="rounded-2xl border border-line bg-ivory p-4"
            >
              <div className="flex items-center gap-3">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-ink">
                    {form.name}
                    <InactiveBadge active={form.active} />
                  </p>
                  <p className="text-[15px] text-muted">
                    {t('settings.consents.version', {
                      version: String(form.version),
                      date: formatShortDate(form.publishedAt),
                    })}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    void run(() =>
                      consentsApi.setTemplateActive(form.id, !form.active),
                    )
                  }
                  aria-label={t(
                    form.active
                      ? 'settings.consents.hideItem'
                      : 'settings.consents.showItem',
                    { name: form.name },
                  )}
                  className="min-h-[44px] px-2 text-wine underline disabled:opacity-60"
                >
                  {form.active
                    ? t('settings.consents.hide')
                    : t('settings.consents.show')}
                </button>
              </div>
              {/* A new version of the form may bring a layout: load again. */}
              <RecommendationSheet key={form.versionId} form={form} />
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}
