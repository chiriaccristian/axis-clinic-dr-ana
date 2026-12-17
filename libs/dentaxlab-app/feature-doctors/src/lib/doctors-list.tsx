import { t } from '@org/dentaxlab-app-util-i18n';
import type { LabDoctor } from '@org/models';

/**
 * Phones: one card per doctor, with a tap-to-call phone number.
 * From `sm` up: a table.
 */
export function DoctorsList({
  doctors,
  onEdit,
}: {
  doctors: LabDoctor[];
  /** Given only to those who may edit. */
  onEdit?: (doctor: LabDoctor) => void;
}) {
  return (
    <table className="block w-full border-collapse text-left text-[14px] sm:table">
      <thead className="sr-only sm:not-sr-only sm:table-header-group">
        <tr className="border-b border-line text-[11px] tracking-[0.1em] text-muted uppercase">
          <th className="py-2 pr-4 font-normal">{t('doctors.col.name')}</th>
          <th className="py-2 pr-4 font-normal">{t('doctors.col.clinic')}</th>
          <th className="py-2 pr-4 font-normal">{t('doctors.col.city')}</th>
          <th className="py-2 pr-4 font-normal">{t('doctors.col.contact')}</th>
          <th className="py-2 pr-4 font-normal">{t('doctors.col.status')}</th>
          {onEdit && (
            <th className="py-2 font-normal">
              <span className="sr-only">{t('doctors.col.actions')}</span>
            </th>
          )}
        </tr>
      </thead>
      <tbody className="grid gap-3 sm:table-row-group">
        {doctors.map((doctor) => (
          <tr
            key={doctor.id}
            className={[
              'block border border-line bg-ivory p-4',
              'sm:table-row sm:border-0 sm:border-b sm:bg-transparent sm:p-0',
              doctor.active ? '' : 'opacity-60',
            ].join(' ')}
          >
            <td className="block font-serif text-[20px] leading-tight break-words text-wine sm:table-cell sm:py-2 sm:pr-4 sm:font-sans sm:text-[14px] sm:text-ink">
              {doctor.name}
              {!doctor.active && (
                <span className="ml-2 font-sans text-[12px] text-muted sm:hidden">
                  {t('doctors.inactive')}
                </span>
              )}
            </td>
            <td className="block text-[14px] text-muted sm:table-cell sm:py-2 sm:pr-4 sm:text-ink">
              <span className="sm:hidden">
                {[doctor.clinic, doctor.city].filter(Boolean).join(' · ')}
              </span>
              <span className="hidden sm:inline">{doctor.clinic ?? '—'}</span>
            </td>
            <td className="hidden py-2 pr-4 sm:table-cell">
              {doctor.city ?? '—'}
            </td>
            <td className="block pt-1 sm:table-cell sm:py-2 sm:pr-4">
              {doctor.phone && (
                <a
                  href={`tel:${doctor.phone.replace(/[^\d+]/g, '')}`}
                  aria-label={t('doctors.call', { phone: doctor.phone })}
                  className="inline-flex min-h-[44px] items-center text-wine underline sm:min-h-0"
                >
                  {doctor.phone}
                </a>
              )}
              {doctor.email && (
                <span className="block text-[13px] break-all text-muted">
                  {doctor.email}
                </span>
              )}
            </td>
            <td className="hidden py-2 pr-4 sm:table-cell">
              {doctor.active ? t('doctors.active') : t('doctors.inactive')}
            </td>
            {onEdit && (
              <td className="block pt-2 sm:table-cell sm:py-2 sm:text-right">
                <button
                  type="button"
                  onClick={() => onEdit(doctor)}
                  aria-label={t('doctors.editLabel', { name: doctor.name })}
                  className="min-h-[44px] w-full cursor-pointer border border-wine bg-transparent px-4 text-[14px] text-wine sm:w-auto sm:min-h-0 sm:border-0 sm:px-0 sm:text-[13px] sm:underline"
                >
                  {t('doctors.edit')}
                </button>
              </td>
            )}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
