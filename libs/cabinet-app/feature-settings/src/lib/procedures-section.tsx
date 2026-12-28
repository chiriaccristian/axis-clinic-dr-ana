import { catalogApi } from '@org/cabinet-app-data-access';
import { formatMoney, t } from '@org/cabinet-app-util-i18n';
import {
  baniToLei,
  leiToBani,
  PRACTICE_LINES,
  parseProcedureInput,
  wholeOrEmpty,
  type PracticeLine,
  type Procedure,
} from '@org/cabinet-models';
import { useState, type FormEvent } from 'react';
import {
  Field,
  FormButtons,
  FormError,
  InactiveBadge,
  inputClass,
  listClass,
  ListStatus,
  rowClass,
  Section,
} from './form-parts';
import { ActiveCheckbox } from './locations-section';
import { codeOf, useList } from './use-list';

type Editing = { procedure: Procedure | null } | null;

const lineLabel = (line: PracticeLine) =>
  line === 'surgery'
    ? t('settings.line.surgery')
    : t('settings.line.aesthetic');

function details(procedure: Procedure): string {
  const parts = [
    t('settings.procedures.minutes', { count: procedure.durationMin }),
  ];
  if (procedure.priceBani !== null)
    parts.push(formatMoney(procedure.priceBani));
  if (procedure.recallDays !== null)
    parts.push(
      t('settings.procedures.recallAfter', { count: procedure.recallDays }),
    );
  return parts.join(' · ');
}

export function ProceduresSection() {
  const { state, reload } = useList(catalogApi.procedures);
  const [editing, setEditing] = useState<Editing>(null);

  return (
    <Section
      title={t('settings.procedures.title')}
      addLabel={t('settings.procedures.add')}
      onAdd={editing ? undefined : () => setEditing({ procedure: null })}
    >
      {editing && (
        <ProcedureForm
          procedure={editing.procedure}
          onDone={(saved) => {
            setEditing(null);
            if (saved) reload();
          }}
        />
      )}
      {state.status !== 'ready' ? (
        <ListStatus
          status={state.status}
          code={state.status === 'error' ? state.code : undefined}
        />
      ) : state.items.length === 0 ? (
        <p className="text-muted">{t('settings.procedures.empty')}</p>
      ) : (
        <div className={listClass}>
          {PRACTICE_LINES.map((line) => {
            const items = state.items.filter((item) => item.line === line);
            if (items.length === 0) return null;
            return (
              <div key={line}>
                <h3 className="bg-blush/60 px-4 py-2 text-[13px] font-bold uppercase tracking-wide text-muted">
                  {lineLabel(line)}
                </h3>
                <ul className="divide-y divide-line border-t border-line">
                  {items.map((procedure) => (
                    <li key={procedure.id} className={rowClass}>
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold text-ink">
                          {procedure.name}
                          <InactiveBadge active={procedure.active} />
                        </p>
                        <p className="text-[15px] text-muted">
                          {details(procedure)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setEditing({ procedure })}
                        aria-label={t('settings.editItem', {
                          name: procedure.name,
                        })}
                        className="min-h-[44px] px-2 text-wine underline"
                      >
                        {t('settings.edit')}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      )}
    </Section>
  );
}

function ProcedureForm({
  procedure,
  onDone,
}: {
  procedure: Procedure | null;
  onDone: (saved: boolean) => void;
}) {
  const [name, setName] = useState(procedure?.name ?? '');
  const [line, setLine] = useState<PracticeLine>(procedure?.line ?? 'surgery');
  const [duration, setDuration] = useState(
    String(procedure?.durationMin ?? 30),
  );
  const [price, setPrice] = useState(baniToLei(procedure?.priceBani ?? null));
  const [recall, setRecall] = useState(
    procedure?.recallDays == null ? '' : String(procedure.recallDays),
  );
  const [active, setActive] = useState(procedure?.active ?? true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  function submit(event: FormEvent) {
    event.preventDefault();
    const priceBani = leiToBani(price);
    const recallDays = wholeOrEmpty(recall);
    // Typed junk must not turn into "no price": refuse it before the parser.
    if (priceBani === undefined) return setError('invalid_price');
    if (recallDays === undefined) return setError('invalid_recall');
    const parsed = parseProcedureInput({
      name,
      line,
      durationMin: wholeOrEmpty(duration),
      priceBani,
      recallDays,
      active,
    });
    if (!parsed.ok) return setError(parsed.code);
    setSaving(true);
    setError(null);
    const request = procedure
      ? catalogApi.updateProcedure(procedure.id, parsed.value)
      : catalogApi.createProcedure(parsed.value);
    request.then(
      () => onDone(true),
      (err: unknown) => {
        setSaving(false);
        setError(codeOf(err));
      },
    );
  }

  return (
    <form
      onSubmit={submit}
      noValidate
      aria-label={
        procedure ? t('settings.procedures.edit') : t('settings.procedures.add')
      }
      className="space-y-4 rounded-2xl border border-wine bg-ivory p-4"
    >
      <Field label={t('settings.procedures.name')}>
        <input
          className={inputClass}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </Field>
      <Field label={t('settings.procedures.line')}>
        <select
          className={inputClass}
          value={line}
          onChange={(e) => setLine(e.target.value as PracticeLine)}
        >
          {PRACTICE_LINES.map((value) => (
            <option key={value} value={value}>
              {lineLabel(value)}
            </option>
          ))}
        </select>
      </Field>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label={t('settings.procedures.duration')}>
          <input
            className={inputClass}
            inputMode="numeric"
            value={duration}
            onChange={(e) => setDuration(e.target.value)}
          />
        </Field>
        <Field label={t('settings.procedures.price')}>
          <input
            className={inputClass}
            inputMode="decimal"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
          />
        </Field>
        <Field label={t('settings.procedures.recall')}>
          <input
            className={inputClass}
            inputMode="numeric"
            value={recall}
            onChange={(e) => setRecall(e.target.value)}
          />
        </Field>
      </div>
      <ActiveCheckbox active={active} onChange={setActive} />
      <FormError code={error} />
      <FormButtons saving={saving} onCancel={() => onDone(false)} />
    </form>
  );
}
