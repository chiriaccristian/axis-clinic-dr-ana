import { t } from '@org/dentaxlab-app-util-i18n';
import type { LabWork } from '@org/models';
import { QrCode } from './qr-code';
import { formatDay, itemsSummary } from './work-format';

/** The address a work's QR code opens: the CRM page of that work. */
export function workUrl(work: Pick<LabWork, 'id'>, origin: string): string {
  return `${origin}/works/${work.id}`;
}

/** Short code printed under the QR, for reading it aloud on the phone. */
export function workCode(work: Pick<LabWork, 'id'>): string {
  return work.id.slice(0, 8).toUpperCase();
}

/**
 * The label that goes on the work's box. On paper it is the only thing
 * printed (see `[data-print-label]` in the CRM styles).
 */
export function WorkLabel({
  work,
  labName,
  origin = window.location.origin,
}: {
  work: LabWork;
  labName: string | null;
  origin?: string;
}) {
  return (
    <div
      data-print-label
      className="flex w-full max-w-[360px] items-start gap-3 border border-black bg-white p-3 text-black"
    >
      <QrCode
        value={workUrl(work, origin)}
        label={t('works.qr.label', { code: workCode(work) })}
        className="h-[120px] w-[120px] shrink-0"
      />
      <div className="min-w-0 text-[12px] leading-snug">
        {labName && <p className="font-medium">{labName}</p>}
        <p className="mt-1 text-[15px] font-medium break-words">
          {work.doctorName}
        </p>
        {work.patientName && <p className="break-words">{work.patientName}</p>}
        <p className="mt-1 break-words">
          {itemsSummary(work)}
          {work.shade ? ` · ${work.shade}` : ''}
        </p>
        <p className="mt-1">
          {formatDay(work.receivedOn)}
          {work.dueOn
            ? ` → ${t('works.due', { date: formatDay(work.dueOn) })}`
            : ''}
        </p>
        <p className="mt-1 font-mono tracking-wider">{workCode(work)}</p>
      </div>
    </div>
  );
}
