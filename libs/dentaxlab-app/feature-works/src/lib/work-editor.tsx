import {
  doctorsApi,
  servicesApi,
  worksApi,
} from '@org/dentaxlab-app-data-access-auth';
import { errorText, formatPrice, t } from '@org/dentaxlab-app-util-i18n';
import {
  PAYMENT_STATUSES,
  VITA_SHADES,
  WORK_MAX_ITEMS,
  WORK_MAX_TECHNICIANS,
  WORK_STATUSES,
  parsePriceToBani,
  type CatalogService,
  type LabDoctor,
  type LabWork,
  type PaymentStatus,
  type SessionUser,
  type WorkInput,
  type WorkStatus,
  type WorkTeamMember,
} from '@org/models';
import { Button, SelectField, TextField } from '@org/ui';
import {
  useCallback,
  useId,
  useMemo,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from 'react';
import { Notice } from './panel';
import { errorCode, useAsync } from './use-async';
import { baniToInput, formatDay, itemsSummary } from './work-format';
import { PaymentBadge, StatusBadge } from './works-list';

export const smallButton =
  'min-h-[44px] cursor-pointer border border-line bg-transparent px-4 text-[14px] text-wine disabled:cursor-default disabled:opacity-50';

export function Heading({
  title,
  onBack,
}: {
  title: string;
  onBack: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="font-serif text-[26px] leading-tight text-wine sm:text-[30px]">
        {title}
      </h2>
      <button type="button" onClick={onBack} className={smallButton}>
        ← {t('works.form.back')}
      </button>
    </div>
  );
}

/**
 * A work's details, read-only, with buttons to move it to another stage and
 * for people of the laboratory to put themselves on or off it (every lab
 * role may do that, even when someone else is working on it).
 */
export function WorkDetails({
  work,
  actor,
  tenantId,
  onChanged,
}: {
  work: LabWork;
  actor: SessionUser;
  tenantId?: string;
  onChanged: (work: LabWork) => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const run = async (action: () => Promise<LabWork>) => {
    setError(null);
    setBusy(true);
    try {
      onChanged(await action());
    } catch (err) {
      setError(errorText(errorCode(err)));
    } finally {
      setBusy(false);
    }
  };
  const move = (status: WorkStatus) =>
    run(() => worksApi.setStatus(work.id, status, tenantId));

  const canJoin = actor.role !== 'super_admin';
  const onWork = work.technicians.some((m) => m.userId === actor.id);
  const full = work.technicians.length >= WORK_MAX_TECHNICIANS;

  const rows: Array<[string, string]> = [
    [t('works.form.doctor'), work.doctorName],
    [t('works.col.patient'), work.patientName ?? '—'],
    [t('works.form.receivedOn'), formatDay(work.receivedOn)],
    [t('works.form.dueOn'), work.dueOn ? formatDay(work.dueOn) : '—'],
    [
      t('works.form.deliveredOn'),
      work.deliveredOn ? formatDay(work.deliveredOn) : '—',
    ],
    [t('works.form.shade'), work.shade ?? '—'],
    [t('works.col.items'), itemsSummary(work)],
    [t('works.col.total'), formatPrice(work.totalBani)],
    [
      t('works.form.technicians'),
      work.technicians.map((m) => m.username).join(', ') || '—',
    ],
    [t('works.form.notes'), work.notes ?? '—'],
  ];

  return (
    <section className="grid gap-4 border border-line bg-ivory p-4 sm:p-6">
      <div className="flex flex-wrap items-center gap-3">
        <StatusBadge work={work} />
        <PaymentBadge work={work} />
      </div>
      <dl className="grid gap-3 text-[15px] sm:grid-cols-2">
        {rows.map(([label, value]) => (
          <div key={label}>
            <dt className="text-[11px] tracking-[0.1em] text-muted uppercase">
              {label}
            </dt>
            <dd className="break-words">{value}</dd>
          </div>
        ))}
      </dl>
      {canJoin && (
        <div className="grid gap-2 sm:flex sm:flex-wrap sm:items-center">
          {onWork ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => void run(() => worksApi.leave(work.id, tenantId))}
              className={smallButton}
            >
              {t('works.team.leave')}
            </button>
          ) : (
            <button
              type="button"
              disabled={busy || full}
              onClick={() => void run(() => worksApi.join(work.id, tenantId))}
              className="min-h-[48px] cursor-pointer bg-wine px-5 text-[15px] text-ivory disabled:cursor-default disabled:opacity-50 sm:min-h-[44px]"
            >
              {t('works.team.join')}
            </button>
          )}
          {!onWork && full && (
            <p className="text-[13px] text-muted">{t('works.team.full')}</p>
          )}
        </div>
      )}
      <div className="grid gap-2 sm:flex sm:flex-wrap">
        {WORK_STATUSES.filter((s) => s !== work.status).map((status) => (
          <button
            key={status}
            type="button"
            disabled={busy}
            onClick={() => void move(status)}
            className={smallButton}
          >
            {t('works.form.moveTo', { status: t(`works.status.${status}`) })}
          </button>
        ))}
      </div>
      {error && <Notice tone="error">{error}</Notice>}
    </section>
  );
}

interface ItemRow {
  key: number;
  serviceId: string;
  quantity: string;
  price: string;
}

interface Draft {
  doctorId: string;
  patientName: string;
  receivedOn: string;
  dueOn: string;
  deliveredOn: string;
  shade: string;
  status: WorkStatus;
  paymentStatus: PaymentStatus;
  items: ItemRow[];
  technicianIds: string[];
  adjustment: string;
  adjustmentReason: string;
  notes: string;
}

let nextKey = 1;
const emptyRow = (): ItemRow => ({
  key: nextKey++,
  serviceId: '',
  quantity: '1',
  price: '',
});

function draftFrom(
  work: LabWork | null,
  today: string,
  technicianIds: string[] = [],
): Draft {
  if (!work)
    return {
      doctorId: '',
      patientName: '',
      receivedOn: today,
      dueOn: '',
      deliveredOn: '',
      shade: '',
      status: 'received',
      paymentStatus: 'unpaid',
      items: [emptyRow()],
      technicianIds,
      adjustment: '',
      adjustmentReason: '',
      notes: '',
    };
  return {
    doctorId: work.doctorId,
    patientName: work.patientName ?? '',
    receivedOn: work.receivedOn,
    dueOn: work.dueOn ?? '',
    deliveredOn: work.deliveredOn ?? '',
    shade: work.shade ?? '',
    status: work.status,
    paymentStatus: work.paymentStatus,
    items: work.items.map((item) => ({
      key: nextKey++,
      serviceId: item.serviceId,
      quantity: String(item.quantity),
      price: baniToInput(item.unitPriceBani),
    })),
    technicianIds: work.technicians.map((m) => m.userId),
    adjustment: work.adjustmentBani ? baniToInput(work.adjustmentBani) : '',
    adjustmentReason: work.adjustmentReason ?? '',
    notes: work.notes ?? '',
  };
}

/** "-50", "−50", "+20,5" → bani; "" → 0; null when not a number. */
function parseSignedPrice(text: string): number | null {
  const trimmed = text.trim();
  if (trimmed === '') return 0;
  const negative = /^[-−]/.test(trimmed);
  const bani = parsePriceToBani(trimmed.replace(/^[-−+]\s*/, ''));
  if (bani === null) return null;
  return negative ? -bani : bani;
}

interface Lists {
  doctors: LabDoctor[];
  services: CatalogService[];
  team: WorkTeamMember[];
}

/** Loads what the form chooses from, then shows it. */
export function WorkEditor(props: {
  work: LabWork | null;
  actor: SessionUser;
  tenantId?: string;
  today: string;
  onBack: () => void;
  onSaved: (work: LabWork) => void;
  onDeleted: () => void;
}) {
  const { tenantId } = props;
  const load = useCallback(async (): Promise<Lists> => {
    const [doctors, services, team] = await Promise.all([
      doctorsApi.list({ tenantId, includeInactive: true }),
      servicesApi.list({ tenantId, includeInactive: true }),
      worksApi.team(tenantId),
    ]);
    return { doctors, services, team };
  }, [tenantId]);
  const [lists] = useAsync(load);

  if (lists.status === 'loading')
    return (
      <p role="status" className="text-muted">
        {t('app.loading')}
      </p>
    );
  if (lists.status === 'error')
    return <Notice tone="error">{errorText(lists.code)}</Notice>;
  return <WorkForm {...props} lists={lists.data} />;
}

function WorkForm({
  work,
  actor,
  tenantId,
  today,
  lists,
  onBack,
  onSaved,
  onDeleted,
}: {
  work: LabWork | null;
  actor: SessionUser;
  tenantId?: string;
  today: string;
  lists: Lists;
  onBack: () => void;
  onSaved: (work: LabWork) => void;
  onDeleted: () => void;
}) {
  // Prices are the manager's: a technician records a work at catalog prices.
  const canPrice = actor.role !== 'technician';
  // Whoever records a work is usually the one who makes it.
  const [draft, setDraft] = useState<Draft>(() =>
    draftFrom(
      work,
      today,
      lists.team.some((m) => m.id === actor.id) ? [actor.id] : [],
    ),
  );
  const [addedDoctors, setAddedDoctors] = useState<LabDoctor[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const notesId = useId();

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) =>
    setDraft((d) => ({ ...d, [key]: value }));
  const setRow = (key: number, patch: Partial<ItemRow>) =>
    setDraft((d) => ({
      ...d,
      items: d.items.map((row) =>
        row.key === key ? { ...row, ...patch } : row,
      ),
    }));

  // New work gets active entries only; an edited one keeps what it had.
  const doctors = [...lists.doctors, ...addedDoctors].filter(
    (d) => d.active || d.id === work?.doctorId,
  );
  const usedServices = new Set(work?.items.map((i) => i.serviceId) ?? []);
  const services = lists.services.filter(
    (s) => s.active || usedServices.has(s.id),
  );
  const servicesById = useMemo(
    () => new Map(lists.services.map((s) => [s.id, s])),
    [lists.services],
  );
  const team = [
    ...lists.team,
    ...(work?.technicians ?? [])
      .filter((m) => !lists.team.some((member) => member.id === m.userId))
      .map((m) => ({
        id: m.userId,
        username: m.username,
        role: 'technician' as const,
      })),
  ];

  const lineTotals = draft.items.map((row) => {
    const quantity = Number(row.quantity);
    const price = parsePriceToBani(row.price);
    return row.serviceId && Number.isInteger(quantity) && price !== null
      ? quantity * price
      : null;
  });
  const adjustment = parseSignedPrice(draft.adjustment);
  const total =
    lineTotals.reduce<number>((sum, line) => sum + (line ?? 0), 0) +
    (adjustment ?? 0);

  const toggleTechnician = (id: string, on: boolean) =>
    set(
      'technicianIds',
      on
        ? [...draft.technicianIds, id]
        : draft.technicianIds.filter((x) => x !== id),
    );

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    const items: WorkInput['items'] = [];
    for (const [index, row] of draft.items.entries()) {
      if (!row.serviceId) continue;
      const price = parsePriceToBani(row.price);
      if (row.price.trim() !== '' && price === null) {
        setError(t('works.form.invalidPrice', { n: index + 1 }));
        return;
      }
      items.push({
        serviceId: row.serviceId,
        quantity: Number(row.quantity),
        unitPriceBani: canPrice ? price : null,
      });
    }
    if (adjustment === null) {
      setError(t('works.form.invalidAdjustment'));
      return;
    }
    const input: WorkInput = {
      doctorId: draft.doctorId,
      patientName: draft.patientName || null,
      receivedOn: draft.receivedOn,
      dueOn: draft.dueOn || null,
      deliveredOn: draft.deliveredOn || null,
      shade: draft.shade || null,
      status: draft.status,
      paymentStatus: draft.paymentStatus,
      items,
      technicianIds: draft.technicianIds,
      adjustmentBani: adjustment,
      adjustmentReason: draft.adjustmentReason || null,
      notes: draft.notes || null,
    };
    setBusy(true);
    try {
      onSaved(
        work
          ? await worksApi.update(work.id, input, tenantId)
          : await worksApi.create(input, tenantId),
      );
    } catch (err) {
      setError(errorText(errorCode(err)));
      setBusy(false);
    }
  };

  const onDelete = async () => {
    if (!work) return;
    setBusy(true);
    try {
      await worksApi.delete(work.id, tenantId);
      onDeleted();
    } catch (err) {
      setError(errorText(errorCode(err)));
      setBusy(false);
    }
  };

  return (
    <section className="border border-line bg-ivory p-4 sm:p-6">
      <Heading
        title={work ? t('works.form.editTitle') : t('works.form.newTitle')}
        onBack={onBack}
      />
      {doctors.length === 0 && <Notice>{t('works.noDoctors')}</Notice>}
      {services.length === 0 && (
        <Notice tone="error">
          {canPrice ? t('works.noServices') : t('works.noServicesTechnician')}
        </Notice>
      )}
      <form onSubmit={onSubmit} className="mt-5 grid gap-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="grid gap-2">
            <SelectField
              label={t('works.form.doctor')}
              value={draft.doctorId}
              onChange={(e) => set('doctorId', e.target.value)}
              required
            >
              <option value="" disabled>
                {t('works.form.doctorPlaceholder')}
              </option>
              {doctors.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </SelectField>
            <NewDoctor
              tenantId={tenantId}
              onAdded={(doctor) => {
                setAddedDoctors((list) => [...list, doctor]);
                set('doctorId', doctor.id);
              }}
            />
          </div>
          <TextField
            label={t('works.form.patient')}
            value={draft.patientName}
            onChange={(e) => set('patientName', e.target.value)}
            autoComplete="off"
            maxLength={120}
          />
          <TextField
            label={t('works.form.receivedOn')}
            type="date"
            value={draft.receivedOn}
            onChange={(e) => set('receivedOn', e.target.value)}
            required
          />
          <TextField
            label={t('works.form.dueOn')}
            type="date"
            value={draft.dueOn}
            min={draft.receivedOn}
            onChange={(e) => set('dueOn', e.target.value)}
          />
          <SelectField
            label={t('works.form.shade')}
            value={draft.shade}
            onChange={(e) => set('shade', e.target.value)}
          >
            <option value="">{t('works.form.noShade')}</option>
            {VITA_SHADES.map((shade) => (
              <option key={shade} value={shade}>
                {shade}
              </option>
            ))}
          </SelectField>
        </div>

        <fieldset className="grid gap-3">
          <legend className="mb-2 font-serif text-[20px] text-wine">
            {t('works.form.items')}
          </legend>
          {draft.items.map((row, index) => (
            <div
              key={row.key}
              className="grid grid-cols-[1fr_1fr_auto] items-end gap-3 border-b border-line pb-3 sm:grid-cols-[minmax(0,3fr)_90px_140px_110px_auto]"
            >
              <div className="col-span-3 sm:col-span-1">
                <SelectField
                  label={t('works.form.service')}
                  value={row.serviceId}
                  onChange={(e) => {
                    const service = servicesById.get(e.target.value);
                    setRow(row.key, {
                      serviceId: e.target.value,
                      price: baniToInput(service?.priceBani ?? null),
                    });
                  }}
                >
                  <option value="" disabled>
                    {t('works.form.servicePlaceholder')}
                  </option>
                  {services.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                      {s.priceBani !== null
                        ? ` · ${formatPrice(s.priceBani)}`
                        : ''}
                    </option>
                  ))}
                </SelectField>
              </div>
              <TextField
                label={t('works.form.quantity')}
                type="number"
                inputMode="numeric"
                min={1}
                max={99}
                value={row.quantity}
                onChange={(e) => setRow(row.key, { quantity: e.target.value })}
              />
              <TextField
                label={t('works.form.unitPrice')}
                inputMode="decimal"
                value={row.price}
                readOnly={!canPrice}
                onChange={(e) => setRow(row.key, { price: e.target.value })}
                autoComplete="off"
              />
              <p className="hidden pb-[9px] text-right text-[14px] sm:block">
                {lineTotals[index] === null
                  ? '—'
                  : formatPrice(lineTotals[index] ?? 0)}
              </p>
              <button
                type="button"
                aria-label={t('works.form.removeItem', { n: index + 1 })}
                disabled={draft.items.length === 1}
                onClick={() =>
                  set(
                    'items',
                    draft.items.filter((r) => r.key !== row.key),
                  )
                }
                className="h-[44px] w-[44px] cursor-pointer border border-line bg-transparent text-[20px] text-wine disabled:opacity-30"
              >
                ×
              </button>
            </div>
          ))}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              disabled={draft.items.length >= WORK_MAX_ITEMS}
              onClick={() => set('items', [...draft.items, emptyRow()])}
              className={smallButton}
            >
              + {t('works.form.addItem')}
            </button>
            <p className="text-[12px] text-muted">
              {canPrice
                ? t('works.form.priceHint')
                : t('works.form.priceHintTechnician')}
            </p>
          </div>
        </fieldset>

        <fieldset>
          <legend className="mb-2 font-serif text-[20px] text-wine">
            {t('works.form.technicians')}
          </legend>
          {team.length === 0 ? (
            <p className="text-[14px] text-muted">{t('works.form.noTeam')}</p>
          ) : (
            <div className="grid gap-1 sm:grid-cols-3">
              {team.map((member) => {
                const checked = draft.technicianIds.includes(member.id);
                return (
                  <label
                    key={member.id}
                    className="flex min-h-[44px] cursor-pointer items-center gap-3 text-[15px]"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={
                        !checked &&
                        draft.technicianIds.length >= WORK_MAX_TECHNICIANS
                      }
                      onChange={(e) =>
                        toggleTechnician(member.id, e.target.checked)
                      }
                      className="h-5 w-5 accent-wine"
                    />
                    {member.username}
                  </label>
                );
              })}
            </div>
          )}
        </fieldset>

        <div className="grid gap-4 sm:grid-cols-3">
          <SelectField
            label={t('works.form.status')}
            value={draft.status}
            onChange={(e) => set('status', e.target.value as WorkStatus)}
          >
            {WORK_STATUSES.map((s) => (
              <option key={s} value={s}>
                {t(`works.status.${s}`)}
              </option>
            ))}
          </SelectField>
          <TextField
            label={t('works.form.deliveredOn')}
            type="date"
            value={draft.deliveredOn}
            min={draft.receivedOn}
            onChange={(e) => set('deliveredOn', e.target.value)}
          />
          {canPrice && (
            <>
              <SelectField
                label={t('works.form.payment')}
                value={draft.paymentStatus}
                onChange={(e) =>
                  set('paymentStatus', e.target.value as PaymentStatus)
                }
              >
                {PAYMENT_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {t(`works.payment.${s}`)}
                  </option>
                ))}
              </SelectField>
              <TextField
                label={t('works.form.adjustment')}
                inputMode="decimal"
                value={draft.adjustment}
                onChange={(e) => set('adjustment', e.target.value)}
                autoComplete="off"
              />
              <div className="sm:col-span-2">
                <TextField
                  label={t('works.form.adjustmentReason')}
                  value={draft.adjustmentReason}
                  onChange={(e) => set('adjustmentReason', e.target.value)}
                  autoComplete="off"
                  maxLength={500}
                />
              </div>
            </>
          )}
        </div>

        <div>
          <label
            htmlFor={notesId}
            className="text-[9px] tracking-[0.14em] text-muted uppercase"
          >
            {t('works.form.notes')}
          </label>
          <textarea
            id={notesId}
            rows={2}
            maxLength={500}
            value={draft.notes}
            onChange={(e) => set('notes', e.target.value)}
            className="block w-full border-0 border-b border-line bg-transparent py-[9px] text-[16px] text-wine outline-0"
          />
        </div>

        <p className="flex items-baseline justify-between border-t border-line pt-4">
          <span className="text-[13px] tracking-[0.1em] text-muted uppercase">
            {t('works.form.total')}
          </span>
          <span className="font-serif text-[28px] text-wine" aria-live="polite">
            {formatPrice(total)}
          </span>
        </p>

        {error && <Notice tone="error">{error}</Notice>}

        <div className="grid gap-3 sm:flex sm:flex-row-reverse sm:justify-between">
          <Button
            type="submit"
            variant="nav"
            disabled={busy}
            className="min-h-[48px] sm:min-h-[44px]"
          >
            {busy ? t('works.form.saving') : t('works.form.save')}
          </Button>
          <div className="grid gap-3 sm:flex">
            <button type="button" onClick={onBack} className={smallButton}>
              {t('works.form.cancel')}
            </button>
            {work && !confirmDelete && (
              <button
                type="button"
                disabled={busy}
                onClick={() => setConfirmDelete(true)}
                className={smallButton}
              >
                {t('works.form.delete')}
              </button>
            )}
          </div>
        </div>
        {confirmDelete && (
          <div
            role="alertdialog"
            aria-label={t('works.form.delete')}
            className="grid gap-3 border border-wine p-4"
          >
            <p className="text-[14px]">{t('works.form.deleteConfirm')}</p>
            <div className="grid gap-3 sm:flex">
              <button
                type="button"
                disabled={busy}
                onClick={() => void onDelete()}
                className="min-h-[44px] cursor-pointer border border-wine bg-wine px-4 text-[14px] text-ivory"
              >
                {t('works.form.deleteYes')}
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className={smallButton}
              >
                {t('works.form.cancel')}
              </button>
            </div>
          </div>
        )}
      </form>
    </section>
  );
}

/**
 * "+ New doctor" under the doctor picker: when a work comes from a client
 * the laboratory does not have yet, add them without leaving the form. Not
 * a nested form (the work form wraps it), so Enter is handled here.
 */
function NewDoctor({
  tenantId,
  onAdded,
}: {
  tenantId?: string;
  onAdded: (doctor: LabDoctor) => void;
}) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const close = () => {
    setOpen(false);
    setName('');
    setError(null);
  };

  const add = async () => {
    if (name.trim() === '') {
      setError(errorText('invalid_name'));
      return;
    }
    setError(null);
    setBusy(true);
    try {
      onAdded(await doctorsApi.create({ name: name.trim() }, tenantId));
      close();
    } catch (err) {
      setError(errorText(errorCode(err)));
    } finally {
      setBusy(false);
    }
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    void add();
  };

  if (!open)
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`${smallButton} justify-self-start`}
      >
        + {t('works.newDoctor.open')}
      </button>
    );

  return (
    <div
      role="group"
      aria-label={t('works.newDoctor.title')}
      className="grid gap-3 border border-line p-3"
    >
      <TextField
        label={t('works.newDoctor.name')}
        value={name}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={onKeyDown}
        autoComplete="off"
        autoFocus
        maxLength={120}
      />
      {error && <Notice tone="error">{error}</Notice>}
      <div className="grid grid-cols-2 gap-3 sm:flex">
        <button
          type="button"
          disabled={busy}
          onClick={() => void add()}
          className="min-h-[44px] cursor-pointer border border-wine bg-wine px-4 text-[14px] text-ivory disabled:opacity-50"
        >
          {busy ? t('works.form.saving') : t('works.newDoctor.add')}
        </button>
        <button type="button" onClick={close} className={smallButton}>
          {t('works.form.cancel')}
        </button>
      </div>
      <p className="text-[12px] text-muted">{t('works.newDoctor.hint')}</p>
    </div>
  );
}
