/** Where a work is in the laboratory. */
export type WorkStatus = 'received' | 'in_progress' | 'ready' | 'delivered';

export const WORK_STATUSES: readonly WorkStatus[] = [
  'received',
  'in_progress',
  'ready',
  'delivered',
];

export type PaymentStatus = 'unpaid' | 'paid';

export const PAYMENT_STATUSES: readonly PaymentStatus[] = ['unpaid', 'paid'];

/** Vita classical shade guide, plus the bleach shades. */
export const VITA_SHADES: readonly string[] = [
  'BL1',
  'BL2',
  'BL3',
  'BL4',
  'A1',
  'A2',
  'A3',
  'A3.5',
  'A4',
  'B1',
  'B2',
  'B3',
  'B4',
  'C1',
  'C2',
  'C3',
  'C4',
  'D2',
  'D3',
  'D4',
];

export const WORK_MAX_ITEMS = 30;
export const WORK_MAX_TECHNICIANS = 3;
export const WORK_ITEM_MAX_QUANTITY = 99;
export const WORK_PRICE_MAX_BANI = 10_000_000;
export const WORK_TEXT_MAX = 500;
export const WORK_PATIENT_MAX = 120;

/** One line of a work, as the API returns it. */
export interface WorkItem {
  id: string;
  serviceId: string;
  /** The service name when the work was saved. */
  serviceName: string;
  /** Number of elements (teeth, units). */
  quantity: number;
  unitPriceBani: number;
}

export interface WorkTechnician {
  userId: string;
  username: string;
}

/** A work, as `GET /api/works` returns it. */
export interface LabWork {
  id: string;
  tenantId: string;
  doctorId: string;
  doctorName: string;
  patientName: string | null;
  /** Dates are YYYY-MM-DD. */
  receivedOn: string;
  dueOn: string | null;
  deliveredOn: string | null;
  shade: string | null;
  status: WorkStatus;
  paymentStatus: PaymentStatus;
  items: WorkItem[];
  technicians: WorkTechnician[];
  /** Photos and PDFs attached to the work. */
  fileCount: number;
  adjustmentBani: number;
  adjustmentReason: string | null;
  totalBani: number;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

/** A line of `WorkInput`. Without a price, the catalog price is used. */
export interface WorkItemInput {
  serviceId: string;
  quantity: number;
  unitPriceBani?: number | null;
}

/** Body of `POST /api/works` and `PUT /api/works/:id` (the whole work). */
export interface WorkInput {
  doctorId: string;
  patientName?: string | null;
  receivedOn: string;
  dueOn?: string | null;
  deliveredOn?: string | null;
  shade?: string | null;
  status?: WorkStatus;
  paymentStatus?: PaymentStatus;
  items: WorkItemInput[];
  /** In order; at most three. */
  technicianIds?: string[];
  adjustmentBani?: number;
  adjustmentReason?: string | null;
  notes?: string | null;
}

/** Body of `PUT /api/works/:id/status` (technicians may do this). */
export interface WorkStatusInput {
  status: WorkStatus;
}

/** Totals of a month, as `GET /api/works` returns them. */
export interface WorkMonthSummary {
  count: number;
  totalBani: number;
  paidBani: number;
  unpaidBani: number;
}

/** Someone of the laboratory who can be put on a work. */
export interface WorkTeamMember {
  id: string;
  username: string;
  role: 'manager' | 'technician';
}

export type WorkInputError =
  | 'invalid_doctor'
  | 'invalid_patient'
  | 'invalid_received_on'
  | 'invalid_due_on'
  | 'invalid_delivered_on'
  | 'invalid_shade'
  | 'invalid_status'
  | 'invalid_payment_status'
  | 'invalid_work_items'
  | 'invalid_quantity'
  | 'invalid_price'
  | 'invalid_technicians'
  | 'invalid_adjustment'
  | 'invalid_notes'
  | 'invalid_total';

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const MONTH_PATTERN = /^(\d{4})-(\d{2})$/;

/** True for a real calendar day written YYYY-MM-DD. */
export function isIsoDate(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const match = DATE_PATTERN.exec(value);
  if (!match) return false;
  const [y, m, d] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const day = new Date(Date.UTC(y, m - 1, d));
  return (
    y >= 2000 &&
    y <= 2100 &&
    day.getUTCFullYear() === y &&
    day.getUTCMonth() === m - 1 &&
    day.getUTCDate() === d
  );
}

/** First and last day of a YYYY-MM month, or null if it is not one. */
export function monthRange(
  month: unknown,
): { from: string; to: string } | null {
  if (typeof month !== 'string') return null;
  const match = MONTH_PATTERN.exec(month);
  if (!match) return null;
  const [y, m] = [Number(match[1]), Number(match[2])];
  if (y < 2000 || y > 2100 || m < 1 || m > 12) return null;
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const mm = String(m).padStart(2, '0');
  return {
    from: `${y}-${mm}-01`,
    to: `${y}-${mm}-${String(last).padStart(2, '0')}`,
  };
}

/** The YYYY-MM month `delta` months away from `month`. */
export function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split('-').map(Number);
  const day = new Date(Date.UTC(y ?? 2000, (m ?? 1) - 1 + delta, 1));
  return `${day.getUTCFullYear()}-${String(day.getUTCMonth() + 1).padStart(2, '0')}`;
}

/** Items plus the adjustment, in bani. */
export function workTotalBani(
  items: ReadonlyArray<{ quantity: number; unitPriceBani: number }>,
  adjustmentBani = 0,
): number {
  return (
    items.reduce((sum, item) => sum + item.quantity * item.unitPriceBani, 0) +
    adjustmentBani
  );
}

export function summarizeWorks(
  works: ReadonlyArray<{ totalBani: number; paymentStatus: PaymentStatus }>,
): WorkMonthSummary {
  const summary: WorkMonthSummary = {
    count: works.length,
    totalBani: 0,
    paidBani: 0,
    unpaidBani: 0,
  };
  for (const work of works) {
    summary.totalBani += work.totalBani;
    if (work.paymentStatus === 'paid') summary.paidBani += work.totalBani;
    else summary.unpaidBani += work.totalBani;
  }
  return summary;
}

function optionalText(
  value: unknown,
  max: number,
  error: WorkInputError,
): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'string' || value.length > max) throw error;
  const trimmed = value.trim().replace(/\s+/g, ' ');
  return trimmed === '' ? null : trimmed;
}

function optionalDate(value: unknown, error: WorkInputError): string | null {
  if (value === undefined || value === null || value === '') return null;
  if (!isIsoDate(value)) throw error;
  return value;
}

function isWholeNumber(value: unknown, min: number, max: number): boolean {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= min &&
    value <= max
  );
}

/** `WorkInput` after validation: every optional field is filled in. */
export interface CleanWorkInput {
  doctorId: string;
  patientName: string | null;
  receivedOn: string;
  dueOn: string | null;
  deliveredOn: string | null;
  shade: string | null;
  status: WorkStatus;
  paymentStatus: PaymentStatus;
  items: Array<{
    serviceId: string;
    quantity: number;
    unitPriceBani: number | null;
  }>;
  technicianIds: string[];
  adjustmentBani: number;
  adjustmentReason: string | null;
  notes: string | null;
}

/**
 * Checks an unknown request body. Returns the clean input or the code of the
 * first invalid field. Prices left out are filled in from the catalog later.
 */
export function validateWorkInput(
  raw: unknown,
): { ok: true; value: CleanWorkInput } | { ok: false; error: WorkInputError } {
  if (typeof raw !== 'object' || raw === null)
    return { ok: false, error: 'invalid_doctor' };
  const body = raw as Record<string, unknown>;
  try {
    const doctorId = body['doctorId'];
    if (typeof doctorId !== 'string' || !UUID_PATTERN.test(doctorId))
      throw 'invalid_doctor';
    const patientName = optionalText(
      body['patientName'],
      WORK_PATIENT_MAX,
      'invalid_patient',
    );
    const receivedOn = body['receivedOn'];
    if (!isIsoDate(receivedOn)) throw 'invalid_received_on';
    const dueOn = optionalDate(body['dueOn'], 'invalid_due_on');
    if (dueOn !== null && dueOn < receivedOn) throw 'invalid_due_on';
    const deliveredOn = optionalDate(
      body['deliveredOn'],
      'invalid_delivered_on',
    );
    if (deliveredOn !== null && deliveredOn < receivedOn)
      throw 'invalid_delivered_on';

    const shadeText = optionalText(body['shade'], 10, 'invalid_shade');
    const shade = shadeText === null ? null : shadeText.toUpperCase();
    if (shade !== null && !VITA_SHADES.includes(shade)) throw 'invalid_shade';

    const status = body['status'] ?? 'received';
    if (!WORK_STATUSES.includes(status as WorkStatus)) throw 'invalid_status';
    const paymentStatus = body['paymentStatus'] ?? 'unpaid';
    if (!PAYMENT_STATUSES.includes(paymentStatus as PaymentStatus))
      throw 'invalid_payment_status';

    const rawItems = body['items'];
    if (
      !Array.isArray(rawItems) ||
      rawItems.length === 0 ||
      rawItems.length > WORK_MAX_ITEMS
    )
      throw 'invalid_work_items';
    const items = rawItems.map((entry: unknown) => {
      if (typeof entry !== 'object' || entry === null)
        throw 'invalid_work_items';
      const item = entry as Record<string, unknown>;
      const serviceId = item['serviceId'];
      if (typeof serviceId !== 'string' || !UUID_PATTERN.test(serviceId))
        throw 'invalid_work_items';
      if (!isWholeNumber(item['quantity'], 1, WORK_ITEM_MAX_QUANTITY))
        throw 'invalid_quantity';
      const price = item['unitPriceBani'];
      if (
        price !== undefined &&
        price !== null &&
        !isWholeNumber(price, 0, WORK_PRICE_MAX_BANI)
      )
        throw 'invalid_price';
      return {
        serviceId,
        quantity: item['quantity'] as number,
        unitPriceBani: (price as number | null | undefined) ?? null,
      };
    });

    const rawTechnicians = body['technicianIds'] ?? [];
    if (
      !Array.isArray(rawTechnicians) ||
      rawTechnicians.length > WORK_MAX_TECHNICIANS ||
      rawTechnicians.some(
        (id) => typeof id !== 'string' || !UUID_PATTERN.test(id),
      ) ||
      new Set(rawTechnicians).size !== rawTechnicians.length
    )
      throw 'invalid_technicians';

    const adjustmentBani = body['adjustmentBani'] ?? 0;
    if (
      !isWholeNumber(adjustmentBani, -WORK_PRICE_MAX_BANI, WORK_PRICE_MAX_BANI)
    )
      throw 'invalid_adjustment';
    const adjustmentReason = optionalText(
      body['adjustmentReason'],
      WORK_TEXT_MAX,
      'invalid_adjustment',
    );
    const notes = optionalText(body['notes'], WORK_TEXT_MAX, 'invalid_notes');

    return {
      ok: true,
      value: {
        doctorId,
        patientName,
        receivedOn,
        dueOn,
        deliveredOn,
        shade,
        status: status as WorkStatus,
        paymentStatus: paymentStatus as PaymentStatus,
        items,
        technicianIds: rawTechnicians as string[],
        adjustmentBani: adjustmentBani as number,
        adjustmentReason,
        notes,
      },
    };
  } catch (error) {
    return { ok: false, error: error as WorkInputError };
  }
}
