import { formatPrice, t } from '@org/dentaxlab-app-util-i18n';
import type { LabWork } from '@org/models';
import { STATUS_TONE, formatDay, isOverdue, itemsSummary } from './work-format';

export function StatusBadge({ work }: { work: LabWork }) {
  return (
    <span
      className={`inline-block rounded-full px-[10px] py-[3px] text-[12px] font-medium whitespace-nowrap ${STATUS_TONE[work.status]}`}
    >
      {t(`works.status.${work.status}`)}
    </span>
  );
}

export function PaymentBadge({ work }: { work: LabWork }) {
  return (
    <span
      className={
        work.paymentStatus === 'paid'
          ? 'text-[12px] font-medium whitespace-nowrap text-success'
          : 'text-[12px] font-medium whitespace-nowrap text-ink'
      }
    >
      {t(`works.payment.${work.paymentStatus}`)}
    </span>
  );
}

/**
 * Phones: one card per work, the whole card opens it.
 * From `sm` up: a table, like the lab's monthly sheet.
 */
export function WorksList({
  works,
  today,
  onOpen,
}: {
  works: LabWork[];
  today: string;
  onOpen: (work: LabWork) => void;
}) {
  return (
    <table className="block w-full border-collapse text-left text-[14px] sm:table">
      <thead className="sr-only sm:not-sr-only sm:table-header-group">
        <tr className="border-b border-line text-[11px] tracking-[0.1em] text-muted uppercase">
          <th className="py-2 pr-3 font-normal">{t('works.col.received')}</th>
          <th className="py-2 pr-3 font-normal">{t('works.col.doctor')}</th>
          <th className="py-2 pr-3 font-normal">{t('works.col.patient')}</th>
          <th className="py-2 pr-3 font-normal">{t('works.col.items')}</th>
          <th className="py-2 pr-3 text-right font-normal">
            {t('works.col.total')}
          </th>
          <th className="py-2 pr-3 font-normal">{t('works.col.status')}</th>
          <th className="py-2 pr-3 font-normal">{t('works.col.payment')}</th>
          <th className="py-2 font-normal">
            <span className="sr-only">{t('works.open')}</span>
          </th>
        </tr>
      </thead>
      <tbody className="grid gap-3 sm:table-row-group">
        {works.map((work) => {
          const overdue = isOverdue(work, today);
          const label = t('works.openLabel', {
            date: formatDay(work.receivedOn),
            doctor: work.doctorName,
          });
          return (
            <tr
              key={work.id}
              className="relative block border border-line bg-ivory p-4 sm:table-row sm:border-0 sm:border-b sm:bg-transparent sm:p-0"
            >
              <td className="flex items-start justify-between gap-3 sm:table-cell sm:py-2 sm:pr-3 sm:align-top">
                <span className="text-[13px] text-muted sm:text-[14px] sm:text-ink">
                  {formatDay(work.receivedOn, true)}
                  {work.dueOn && (
                    <span
                      className={`block text-[12px] ${overdue ? 'font-medium text-danger' : 'text-muted'}`}
                    >
                      {overdue
                        ? t('works.overdue')
                        : t('works.due', { date: formatDay(work.dueOn, true) })}
                    </span>
                  )}
                </span>
                <span className="text-right font-serif text-[20px] leading-none text-wine sm:hidden">
                  {formatPrice(work.totalBani)}
                </span>
              </td>
              <td className="block pt-1 font-serif text-[19px] leading-tight break-words text-wine sm:table-cell sm:py-2 sm:pr-3 sm:align-top sm:font-sans sm:text-[14px] sm:text-ink">
                {work.doctorName}
              </td>
              <td className="block text-[14px] break-words sm:table-cell sm:py-2 sm:pr-3 sm:align-top">
                {work.patientName ?? (
                  <span className="text-muted italic">
                    {t('works.noPatient')}
                  </span>
                )}
              </td>
              <td className="block pt-1 text-[13px] text-muted sm:table-cell sm:max-w-[320px] sm:py-2 sm:pr-3 sm:align-top sm:text-[14px] sm:text-ink">
                {itemsSummary(work)}
                {work.shade && (
                  <span className="text-muted"> · {work.shade}</span>
                )}
                {work.fileCount > 0 && <FileCount count={work.fileCount} />}
              </td>
              <td className="hidden py-2 pr-3 text-right align-top whitespace-nowrap sm:table-cell">
                {formatPrice(work.totalBani)}
              </td>
              <td className="inline-block pt-3 pr-3 sm:table-cell sm:py-2 sm:align-top">
                <StatusBadge work={work} />
              </td>
              <td className="inline-block pt-3 sm:table-cell sm:py-2 sm:pr-3 sm:align-top">
                <PaymentBadge work={work} />
              </td>
              <td className="block sm:table-cell sm:py-2 sm:text-right sm:align-top">
                {/* Phones: the button covers the card, so a tap anywhere opens it. */}
                <button
                  type="button"
                  onClick={() => onOpen(work)}
                  aria-label={label}
                  className="absolute inset-0 cursor-pointer bg-transparent sm:static sm:min-h-0 sm:text-[13px] sm:text-wine sm:underline"
                >
                  <span className="hidden sm:inline">{t('works.open')}</span>
                </button>
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

/** Small camera mark with the number of photos and PDFs on a work. */
function FileCount({ count }: { count: number }) {
  return (
    <span
      className="ml-2 inline-flex items-center gap-1 align-middle text-[12px] whitespace-nowrap text-muted"
      title={t('works.files.count', { n: count })}
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        className="h-[14px] w-[14px]"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M4 7h3l2-3h6l2 3h3v13H4z" />
        <circle cx="12" cy="13" r="4" />
      </svg>
      <span aria-hidden="true">{count}</span>
      <span className="sr-only">{t('works.files.count', { n: count })}</span>
    </span>
  );
}
