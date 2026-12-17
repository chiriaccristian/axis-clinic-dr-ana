import { servicesApi } from '@org/dentaxlab-app-data-access-auth';
import { errorText, formatPrice, t } from '@org/dentaxlab-app-util-i18n';
import {
  parsePriceList,
  planPriceListImport,
  type CatalogService,
  type ParsedPriceList,
  type PriceListImportResult,
  type PriceListPlan,
} from '@org/models';
import { Button } from '@org/ui';
import { useId, useState, type ReactNode } from 'react';
import { Notice, Panel } from './panel';
import { errorCode } from './use-async';

interface Preview {
  parsed: ParsedPriceList;
  plan: PriceListPlan;
}

/**
 * Paste two columns from a spreadsheet, check what would change, apply.
 * The preview uses the same matching rules as the server.
 */
export function PriceListImport({
  catalog,
  tenantId,
  onImported,
}: {
  /** The whole catalog, inactive services included. */
  catalog: CatalogService[];
  tenantId?: string;
  onImported: () => void;
}) {
  const textId = useId();
  const [text, setText] = useState('');
  const [preview, setPreview] = useState<Preview | null>(null);
  const [result, setResult] = useState<PriceListImportResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const check = () => {
    setResult(null);
    setError(null);
    const parsed = parsePriceList(text);
    setPreview({ parsed, plan: planPriceListImport(catalog, parsed.items) });
  };

  const apply = async () => {
    if (!preview) return;
    setError(null);
    setBusy(true);
    try {
      const done = await servicesApi.importPriceList(
        preview.parsed.items.map(({ name, priceBani }) => ({
          name,
          priceBani,
        })),
        tenantId,
      );
      setResult(done);
      setPreview(null);
      setText('');
      onImported();
    } catch (err) {
      setError(errorText(errorCode(err)));
    } finally {
      setBusy(false);
    }
  };

  const changes = preview
    ? preview.plan.create.length + preview.plan.update.length
    : 0;

  return (
    <Panel title={t('priceList.title')}>
      <p className="mt-2 text-[14px] text-muted">{t('priceList.intro')}</p>
      <label
        htmlFor={textId}
        className="mt-4 block text-[9px] tracking-[0.14em] text-muted uppercase"
      >
        {t('priceList.text')}
      </label>
      <textarea
        id={textId}
        value={text}
        onChange={(event) => {
          setText(event.target.value);
          setPreview(null);
        }}
        rows={6}
        spellCheck={false}
        placeholder={t('priceList.placeholder')}
        className="mt-1 block w-full resize-y border border-line bg-ivory p-3 font-mono text-[14px] text-ink outline-wine"
      />
      {!preview && (
        <Button
          variant="primary"
          className="mt-3 min-h-[48px] w-full sm:w-auto"
          disabled={text.trim() === ''}
          onClick={check}
        >
          {t('priceList.preview')}
        </Button>
      )}

      {preview && (
        <div className="mt-4 grid gap-3 text-[14px]">
          {preview.parsed.items.length === 0 ? (
            <Notice tone="error">{t('priceList.nothing')}</Notice>
          ) : (
            <p role="status" className="font-medium text-ink">
              {t('priceList.summary', {
                create: preview.plan.create.length,
                update: preview.plan.update.length,
                unchanged: preview.plan.unchanged.length,
              })}
            </p>
          )}
          <Details
            title={t('priceList.new')}
            count={preview.plan.create.length}
          >
            {preview.plan.create.map((item) => (
              <li key={item.name}>
                {item.name} · {formatPrice(item.priceBani)}
              </li>
            ))}
          </Details>
          <Details
            title={t('priceList.changed')}
            count={preview.plan.update.length}
          >
            {preview.plan.update.map(({ service, item }) => (
              <li key={service.id}>
                {service.name} ·{' '}
                {service.priceBani === null
                  ? t('services.noPrice')
                  : formatPrice(service.priceBani)}{' '}
                → {formatPrice(item.priceBani)}
                {!service.active && ` (${t('priceList.reactivated')})`}
              </li>
            ))}
          </Details>
          <Details
            title={t('priceList.duplicates')}
            count={preview.parsed.duplicates.length}
          >
            {preview.parsed.duplicates.map((d) => (
              <li key={d.line}>
                {t('priceList.duplicate', {
                  line: d.line,
                  name: d.name,
                  price: formatPrice(d.priceBani),
                  kept: d.keptLine,
                })}
              </li>
            ))}
          </Details>
          <Details
            title={t('priceList.issues')}
            count={preview.parsed.issues.length}
          >
            {preview.parsed.issues.map((issue) => (
              <li key={issue.line}>
                {t(`priceList.issue.${issue.reason}`, {
                  line: issue.line,
                  text: issue.text,
                })}
              </li>
            ))}
          </Details>
          {preview.parsed.items.length > 0 && changes === 0 && (
            <Notice>{t('priceList.noChanges')}</Notice>
          )}
          <div className="flex flex-col gap-3 sm:flex-row">
            <Button
              variant="nav"
              className="min-h-[48px]"
              disabled={busy || changes === 0}
              onClick={() => void apply()}
            >
              {busy ? t('priceList.applying') : t('priceList.apply')}
            </Button>
            <button
              type="button"
              disabled={busy}
              onClick={() => setPreview(null)}
              className="min-h-[48px] cursor-pointer border border-line bg-transparent px-5 text-[14px] text-wine"
            >
              {t('priceList.cancel')}
            </button>
          </div>
        </div>
      )}
      {error && <Notice tone="error">{error}</Notice>}
      {result && (
        <Notice>
          {t('priceList.done', {
            created: result.created,
            updated: result.updated,
            unchanged: result.unchanged,
          })}
        </Notice>
      )}
    </Panel>
  );
}

function Details({
  title,
  count,
  children,
}: {
  title: string;
  count: number;
  children: ReactNode;
}) {
  if (count === 0) return null;
  return (
    <details className="border border-line bg-ivory px-3 py-2">
      <summary className="min-h-[32px] cursor-pointer py-1">
        {title} ({count})
      </summary>
      <ul className="mt-2 grid max-h-64 gap-1 overflow-y-auto pb-1 text-[13px] text-muted">
        {children}
      </ul>
    </details>
  );
}
