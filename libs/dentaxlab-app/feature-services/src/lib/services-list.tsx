import { formatPrice, t } from '@org/dentaxlab-app-util-i18n';
import type { CatalogService } from '@org/models';

/**
 * Phones: one card per service, name and price in large type.
 * From `sm` up: a table.
 */
export function ServicesList({
  services,
  onEdit,
}: {
  services: CatalogService[];
  /** Given only to those who may edit the catalog. */
  onEdit?: (service: CatalogService) => void;
}) {
  if (services.length === 0) {
    return <p className="text-muted">{t('services.empty')}</p>;
  }
  return (
    <table className="block w-full border-collapse text-left text-[14px] sm:table">
      <thead className="sr-only sm:not-sr-only sm:table-header-group">
        <tr className="border-b border-line text-[11px] tracking-[0.1em] text-muted uppercase">
          <th className="py-2 pr-4 font-normal">{t('services.col.name')}</th>
          <th className="py-2 pr-4 font-normal">
            {t('services.col.category')}
          </th>
          <th className="py-2 pr-4 text-right font-normal">
            {t('services.col.price')}
          </th>
          <th className="py-2 pr-4 font-normal">{t('services.col.status')}</th>
          {onEdit && (
            <th className="py-2 font-normal">
              <span className="sr-only">{t('services.col.actions')}</span>
            </th>
          )}
        </tr>
      </thead>
      <tbody className="grid gap-3 sm:table-row-group">
        {services.map((service) => (
          <tr
            key={service.id}
            className={[
              'grid grid-cols-[1fr_auto] items-baseline gap-x-4 gap-y-1 border border-line bg-ivory p-4',
              'sm:table-row sm:border-0 sm:border-b sm:bg-transparent sm:p-0',
              service.active ? '' : 'opacity-60',
            ].join(' ')}
          >
            <td className="min-w-0 font-serif text-[20px] leading-tight break-words text-wine sm:table-cell sm:py-2 sm:pr-4 sm:font-sans sm:text-[14px] sm:text-ink">
              {service.name}
              {service.description && (
                <span className="mt-1 block font-sans text-[13px] text-muted">
                  {service.description}
                </span>
              )}
            </td>
            <td className="col-start-2 row-start-1 text-right text-[16px] whitespace-nowrap text-ink sm:hidden">
              {priceText(service)}
            </td>
            <td className="col-span-2 text-[13px] text-muted sm:table-cell sm:py-2 sm:pr-4 sm:text-[14px] sm:text-ink">
              {service.category ?? <span className="hidden sm:inline">—</span>}
            </td>
            <td className="hidden py-2 pr-4 text-right whitespace-nowrap sm:table-cell">
              {priceText(service)}
            </td>
            <td className="col-span-2 text-[13px] sm:table-cell sm:py-2 sm:pr-4 sm:text-[14px]">
              {service.active ? (
                <span className="hidden sm:inline">{t('services.active')}</span>
              ) : (
                t('services.inactive')
              )}
            </td>
            {onEdit && (
              <td className="col-span-2 pt-2 sm:table-cell sm:py-2 sm:text-right">
                <button
                  type="button"
                  onClick={() => onEdit(service)}
                  aria-label={t('services.editLabel', { name: service.name })}
                  className="min-h-[44px] w-full cursor-pointer border border-wine bg-transparent px-4 text-[14px] text-wine sm:w-auto sm:min-h-0 sm:border-0 sm:px-0 sm:text-[13px] sm:underline"
                >
                  {t('services.edit')}
                </button>
              </td>
            )}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function priceText(service: CatalogService): string {
  return service.priceBani === null
    ? t('services.noPrice')
    : formatPrice(service.priceBani);
}
