import { DEFAULT_TIME_ZONE } from '@org/crm-util-i18n';
import type { LabWork, WorkStatus } from '@org/models';

/** Today in the laboratory's time zone, as YYYY-MM-DD. */
export function todayIso(timeZone: string = DEFAULT_TIME_ZONE): string {
  // Swedish formatting is ISO-like: 2026-12-11.
  return new Intl.DateTimeFormat('sv-SE', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

/** "2026-12-03" → "03.12.2026"; `short` drops the year. */
export function formatDay(iso: string, short = false): string {
  const [y, m, d] = iso.split('-');
  return short ? `${d}.${m}` : `${d}.${m}.${y}`;
}

/** "2026-12" → "Decembrie 2026". */
export function formatMonth(month: string): string {
  const [y, m] = month.split('-').map(Number);
  const text = new Intl.DateTimeFormat('ro-RO', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(y ?? 2000, (m ?? 1) - 1, 1)));
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** "3× Coroană zirconiu, 1× Model" */
export function itemsSummary(work: Pick<LabWork, 'items'>): string {
  return work.items
    .map((item) => `${item.quantity}× ${item.serviceName}`)
    .join(', ');
}

/** Bani as a lei amount people can edit: 30000 → "300", 30050 → "300,50". */
export function baniToInput(bani: number | null): string {
  if (bani === null) return '';
  const sign = bani < 0 ? '-' : '';
  const abs = Math.abs(bani);
  const lei = Math.floor(abs / 100);
  const rest = abs % 100;
  return rest === 0
    ? `${sign}${lei}`
    : `${sign}${lei},${String(rest).padStart(2, '0')}`;
}

export const STATUS_TONE: Record<WorkStatus, string> = {
  received: 'border-line text-ink',
  in_progress: 'border-[#c9a227] text-[#7a5d00]',
  ready: 'border-[#4a7c59] text-[#2f5a3b]',
  delivered: 'border-transparent bg-line/60 text-muted',
};

export function isOverdue(work: LabWork, today: string): boolean {
  return (
    work.dueOn !== null && work.status !== 'delivered' && work.dueOn < today
  );
}
