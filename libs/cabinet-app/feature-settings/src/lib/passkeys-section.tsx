import { authApi, passkeysApi } from '@org/cabinet-app-data-access';
import { formatShortDate, t } from '@org/cabinet-app-util-i18n';
import {
  PASSKEY_NAME_MAX,
  parsePasskeyName,
  type PasskeyInfo,
} from '@org/cabinet-models';
import { useEffect, useState, type FormEvent } from 'react';
import {
  Field,
  FormButtons,
  FormError,
  inputClass,
  listClass,
  ListStatus,
  rowClass,
  Section,
} from './form-parts';
import { codeOf, useList } from './use-list';

/** A starting name for this device, from what the browser says it is. */
export function guessDeviceName(
  userAgent: string,
  touchPoints: number,
): string {
  const tablet =
    /iPad|Tablet/i.test(userAgent) ||
    (/Android/i.test(userAgent) && !/Mobile/i.test(userAgent)) ||
    (/Macintosh/i.test(userAgent) && touchPoints > 1);
  if (tablet) return t('settings.passkeys.tablet');
  if (/iPhone|Android/i.test(userAgent)) return t('settings.passkeys.phone');
  return t('settings.passkeys.computer');
}

type Availability = 'loading' | 'on' | 'off';

/**
 * The logged-in user's own devices that may log in with fingerprint or
 * Face ID. A device is added from itself, after a Google login.
 */
export function PasskeysSection() {
  const [availability, setAvailability] = useState<Availability>('loading');
  const [adding, setAdding] = useState(false);
  const { state, reload } = useList(passkeysApi.list);

  useEffect(() => {
    let active = true;
    authApi
      .config()
      .then(
        (config) =>
          active &&
          setAvailability(
            config.passkeys && passkeysApi.supported() ? 'on' : 'off',
          ),
      )
      .catch(() => active && setAvailability('off'));
    return () => {
      active = false;
    };
  }, []);

  return (
    <Section
      title={t('settings.passkeys.title')}
      addLabel={t('settings.passkeys.add')}
      onAdd={
        availability === 'on' && !adding ? () => setAdding(true) : undefined
      }
    >
      <p className="text-[15px] text-muted">{t('settings.passkeys.intro')}</p>
      {availability === 'off' && (
        <p className="rounded-2xl border border-line bg-ivory p-4 text-ink">
          {t('settings.passkeys.unavailable')}
        </p>
      )}
      {adding && (
        <AddDeviceForm
          onDone={(saved) => {
            setAdding(false);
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
        <p className="text-muted">{t('settings.passkeys.empty')}</p>
      ) : (
        <ul className={listClass}>
          {state.items.map((device) => (
            <DeviceRow key={device.id} device={device} onRemoved={reload} />
          ))}
        </ul>
      )}
    </Section>
  );
}

function DeviceRow({
  device,
  onRemoved,
}: {
  device: PasskeyInfo;
  onRemoved: () => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function remove() {
    setBusy(true);
    setError(null);
    passkeysApi.remove(device.id).then(onRemoved, (err: unknown) => {
      setBusy(false);
      setConfirming(false);
      setError(codeOf(err));
    });
  }

  return (
    <li className={`${rowClass} flex-wrap`}>
      <div className="min-w-0 flex-1">
        <p className="font-semibold text-ink">{device.name}</p>
        <p className="text-[15px] text-muted">
          {t('settings.passkeys.addedOn', {
            date: formatShortDate(device.createdAt),
          })}
          {' · '}
          {device.lastUsedAt
            ? t('settings.passkeys.usedOn', {
                date: formatShortDate(device.lastUsedAt),
              })
            : t('settings.passkeys.neverUsed')}
        </p>
        <FormError code={error} />
      </div>
      {confirming ? (
        <div className="flex items-center gap-2">
          <span className="text-ink">{t('settings.passkeys.confirm')}</span>
          <button
            type="button"
            onClick={remove}
            disabled={busy}
            className="min-h-[44px] rounded-full bg-wine px-4 font-semibold text-ivory disabled:opacity-60"
          >
            {t('settings.passkeys.yes')}
          </button>
          <button
            type="button"
            onClick={() => setConfirming(false)}
            className="min-h-[44px] rounded-full border border-line px-4 text-ink"
          >
            {t('settings.passkeys.no')}
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setConfirming(true)}
          aria-label={t('settings.passkeys.removeItem', { name: device.name })}
          className="min-h-[44px] px-2 text-wine underline"
        >
          {t('settings.passkeys.remove')}
        </button>
      )}
    </li>
  );
}

function AddDeviceForm({ onDone }: { onDone: (saved: boolean) => void }) {
  const [name, setName] = useState(() =>
    guessDeviceName(navigator.userAgent, navigator.maxTouchPoints),
  );
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  function submit(event: FormEvent) {
    event.preventDefault();
    const parsed = parsePasskeyName({ name });
    if (!parsed.ok) {
      setError(parsed.code);
      return;
    }
    setSaving(true);
    setError(null);
    passkeysApi.add(parsed.value).then(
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
      aria-label={t('settings.passkeys.add')}
      className="space-y-4 rounded-2xl border border-wine bg-ivory p-4"
    >
      <p className="text-[15px] text-muted">{t('settings.passkeys.addHint')}</p>
      <Field label={t('settings.passkeys.name')}>
        <input
          className={inputClass}
          value={name}
          maxLength={PASSKEY_NAME_MAX}
          onChange={(e) => setName(e.target.value)}
        />
      </Field>
      <FormError code={error} />
      <FormButtons saving={saving} onCancel={() => onDone(false)} />
    </form>
  );
}
