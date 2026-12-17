import { doctorsApi } from '@org/dentaxlab-app-data-access-auth';
import { errorText, t } from '@org/dentaxlab-app-util-i18n';
import {
  parseDoctorList,
  planDoctorListImport,
  type DoctorListImportResult,
  type LabDoctor,
  type ParsedDoctorList,
} from '@org/models';
import { Button } from '@org/ui';
import { useId, useState, type ReactNode } from 'react';
import { Notice, Panel } from './panel';
import { errorCode } from './use-async';

interface Preview {
  parsed: ParsedDoctorList;
  plan: { create: string[]; existing: LabDoctor[] };
}

/** Paste a column of names, see which are new, add them. */
export function DoctorListImport({
  doctors,
  tenantId,
  onImported,
}: {
  /** Every doctor of the lab, inactive ones included. */
  doctors: LabDoctor[];
  tenantId?: string;
  onImported: () => void;
}) {
  const textId = useId();
  const [text, setText] = useState('');
  const [preview, setPreview] = useState<Preview | null>(null);
  const [result, setResult] = useState<DoctorListImportResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const check = () => {
    setResult(null);
    setError(null);
    const parsed = parseDoctorList(text);
    setPreview({ parsed, plan: planDoctorListImport(doctors, parsed.names) });
  };

  const apply = async () => {
    if (!preview) return;
    setError(null);
    setBusy(true);
    try {
      const done = await doctorsApi.importNames(preview.parsed.names, tenantId);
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

  const reactivations = preview
    ? preview.plan.existing.filter((d) => !d.active).length
    : 0;
  const changes = preview ? preview.plan.create.length + reactivations : 0;

  return (
    <Panel title={t('doctorList.title')}>
      <p className="mt-2 text-[14px] text-muted">{t('doctorList.intro')}</p>
      <label
        htmlFor={textId}
        className="mt-4 block text-[9px] tracking-[0.14em] text-muted uppercase"
      >
        {t('doctorList.text')}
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
        placeholder={t('doctorList.placeholder')}
        className="mt-1 block w-full resize-y border border-line bg-ivory p-3 text-[16px] text-ink outline-wine"
      />
      {!preview && (
        <Button
          variant="primary"
          className="mt-3 min-h-[48px] w-full sm:w-auto"
          disabled={text.trim() === ''}
          onClick={check}
        >
          {t('doctorList.preview')}
        </Button>
      )}

      {preview && (
        <div className="mt-4 grid gap-3 text-[14px]">
          {preview.parsed.names.length === 0 ? (
            <Notice tone="error">{t('doctorList.nothing')}</Notice>
          ) : (
            <p role="status" className="font-medium text-ink">
              {t('doctorList.summary', {
                create: preview.plan.create.length,
                existing: preview.plan.existing.length,
              })}
            </p>
          )}
          <Details
            title={t('doctorList.new')}
            count={preview.plan.create.length}
          >
            {preview.plan.create.map((name) => (
              <li key={name}>{name}</li>
            ))}
          </Details>
          <Details
            title={t('doctorList.existing')}
            count={preview.plan.existing.length}
          >
            {preview.plan.existing.map((doctor) => (
              <li key={doctor.id}>
                {doctor.name}
                {!doctor.active && ` (${t('doctorList.reactivated')})`}
              </li>
            ))}
          </Details>
          <Details
            title={t('doctorList.repeated')}
            count={preview.parsed.repeated.length}
          >
            {preview.parsed.repeated.map((r) => (
              <li key={r.line}>
                {t('doctorList.repeatedLine', {
                  line: r.line,
                  name: r.name,
                  same: r.sameAsLine,
                })}
              </li>
            ))}
          </Details>
          <Details
            title={t('doctorList.skipped')}
            count={preview.parsed.skipped.length}
          >
            {preview.parsed.skipped.map((s) => (
              <li key={s.line}>
                {t('doctorList.skippedLine', { line: s.line, text: s.text })}
              </li>
            ))}
          </Details>
          {preview.parsed.names.length > 0 && changes === 0 && (
            <Notice>{t('doctorList.noChanges')}</Notice>
          )}
          <div className="flex flex-col gap-3 sm:flex-row">
            <Button
              variant="nav"
              className="min-h-[48px]"
              disabled={busy || changes === 0}
              onClick={() => void apply()}
            >
              {busy ? t('doctorList.applying') : t('doctorList.apply')}
            </Button>
            <button
              type="button"
              disabled={busy}
              onClick={() => setPreview(null)}
              className="min-h-[48px] cursor-pointer border border-line bg-transparent px-5 text-[14px] text-wine"
            >
              {t('doctorList.cancel')}
            </button>
          </div>
        </div>
      )}
      {error && <Notice tone="error">{error}</Notice>}
      {result && (
        <Notice>
          {t('doctorList.done', {
            created: result.created,
            existing: result.existing,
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
