import { t } from '@org/dentaxlab-app-util-i18n';
import {
  parsePriceToBani,
  type CatalogService,
  type ServiceInput,
} from '@org/models';
import { TextField } from '@org/ui';
import { useId } from 'react';

/** Name, category, price and description inputs, shared by add and edit. */
export function ServiceFields({ service }: { service?: CatalogService }) {
  const descriptionId = useId();
  return (
    <>
      <TextField
        label={t('services.form.name')}
        name="name"
        autoComplete="off"
        defaultValue={service?.name}
        required
        maxLength={120}
      />
      <TextField
        label={t('services.form.price')}
        name="price"
        inputMode="decimal"
        autoComplete="off"
        placeholder="0"
        defaultValue={
          service?.priceBani == null
            ? ''
            : String(service.priceBani / 100).replace('.', ',')
        }
      />
      <TextField
        label={t('services.form.category')}
        name="category"
        autoComplete="off"
        defaultValue={service?.category ?? ''}
        maxLength={500}
      />
      <div>
        <label
          htmlFor={descriptionId}
          className="text-[9px] tracking-[0.14em] text-muted uppercase"
        >
          {t('services.form.description')}
        </label>
        <textarea
          id={descriptionId}
          name="description"
          rows={2}
          maxLength={500}
          defaultValue={service?.description ?? ''}
          className="block w-full resize-y border-0 border-b border-line bg-transparent py-[9px] text-wine outline-0"
        />
      </div>
    </>
  );
}

/** Reads the fields above; null price text means "no price". */
export function readServiceForm(
  form: FormData,
): { ok: true; input: ServiceInput } | { ok: false } {
  const priceText = String(form.get('price') ?? '').trim();
  const priceBani = priceText === '' ? null : parsePriceToBani(priceText);
  if (priceText !== '' && priceBani === null) return { ok: false };
  return {
    ok: true,
    input: {
      name: String(form.get('name') ?? ''),
      category: String(form.get('category') ?? ''),
      description: String(form.get('description') ?? ''),
      priceBani,
    },
  };
}
