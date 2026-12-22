import { catalogApi } from '@org/cabinet-app-data-access';
import { t } from '@org/cabinet-app-util-i18n';
import {
  DEFAULT_LOCATION_COLOR,
  parseLocationInput,
  type Location,
} from '@org/cabinet-models';
import { useState, type FormEvent } from 'react';
import {
  Field,
  FormButtons,
  FormError,
  InactiveBadge,
  inputClass,
  ListStatus,
  Section,
} from './form-parts';
import { codeOf, useList } from './use-list';

/** The form is open for a new location (`null`) or for one being edited. */
type Editing = { location: Location | null } | null;

export function LocationsSection() {
  const { state, reload } = useList(catalogApi.locations);
  const [editing, setEditing] = useState<Editing>(null);

  return (
    <Section
      title={t('settings.locations.title')}
      addLabel={t('settings.locations.add')}
      onAdd={editing ? undefined : () => setEditing({ location: null })}
    >
      {editing && (
        <LocationForm
          location={editing.location}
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
        <p className="text-muted">{t('settings.locations.empty')}</p>
      ) : (
        <ul className="space-y-3">
          {state.items.map((location) => (
            <li
              key={location.id}
              className="flex items-center gap-3 rounded-2xl border border-line bg-ivory p-4"
            >
              <span
                aria-hidden="true"
                className="h-4 w-4 shrink-0 rounded-full"
                style={{ backgroundColor: location.color }}
              />
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-ink">
                  {location.name}
                  <InactiveBadge active={location.active} />
                </p>
                {location.address && (
                  <p className="truncate text-[15px] text-muted">
                    {location.address}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setEditing({ location })}
                aria-label={t('settings.editItem', { name: location.name })}
                className="min-h-[44px] px-2 text-wine underline"
              >
                {t('settings.edit')}
              </button>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

function LocationForm({
  location,
  onDone,
}: {
  location: Location | null;
  onDone: (saved: boolean) => void;
}) {
  const [name, setName] = useState(location?.name ?? '');
  const [address, setAddress] = useState(location?.address ?? '');
  const [mapsUrl, setMapsUrl] = useState(location?.mapsUrl ?? '');
  const [color, setColor] = useState(location?.color ?? DEFAULT_LOCATION_COLOR);
  const [active, setActive] = useState(location?.active ?? true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  function submit(event: FormEvent) {
    event.preventDefault();
    const parsed = parseLocationInput({
      name,
      address,
      mapsUrl,
      color,
      active,
    });
    if (!parsed.ok) {
      setError(parsed.code);
      return;
    }
    setSaving(true);
    setError(null);
    const request = location
      ? catalogApi.updateLocation(location.id, parsed.value)
      : catalogApi.createLocation(parsed.value);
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
        location ? t('settings.locations.edit') : t('settings.locations.add')
      }
      className="space-y-4 rounded-2xl border border-wine bg-ivory p-4"
    >
      <Field label={t('settings.locations.name')}>
        <input
          className={inputClass}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </Field>
      <Field label={t('settings.locations.address')}>
        <input
          className={inputClass}
          value={address}
          onChange={(e) => setAddress(e.target.value)}
        />
      </Field>
      <Field label={t('settings.locations.mapsUrl')}>
        <input
          className={inputClass}
          type="url"
          inputMode="url"
          placeholder="https://maps.app.goo.gl/…"
          value={mapsUrl}
          onChange={(e) => setMapsUrl(e.target.value)}
        />
      </Field>
      <Field label={t('settings.locations.color')}>
        <input
          className="mt-1 block h-12 w-20 rounded-xl border border-line bg-white"
          type="color"
          value={color}
          onChange={(e) => setColor(e.target.value)}
        />
      </Field>
      <ActiveCheckbox active={active} onChange={setActive} />
      <FormError code={error} />
      <FormButtons saving={saving} onCancel={() => onDone(false)} />
    </form>
  );
}

export function ActiveCheckbox({
  active,
  onChange,
}: {
  active: boolean;
  onChange: (active: boolean) => void;
}) {
  return (
    <label className="flex min-h-[44px] items-center gap-3 text-ink">
      <input
        type="checkbox"
        className="h-5 w-5 accent-wine"
        checked={active}
        onChange={(e) => onChange(e.target.checked)}
      />
      {t('settings.active')}
    </label>
  );
}
