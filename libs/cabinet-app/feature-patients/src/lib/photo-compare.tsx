import { formatShortDate, t } from '@org/cabinet-app-util-i18n';
import type { PatientPhoto } from '@org/cabinet-models';
import { useState } from 'react';
import { secondaryButton } from './shared';

type Mode = 'side' | 'overlay';

/**
 * Two photos of a patient, the earlier as "before": side by side, or one
 * over the other with a slider that uncovers the later one.
 */
export function PhotoCompare({
  photos,
  onClose,
}: {
  photos: [PatientPhoto, PatientPhoto];
  onClose: () => void;
}) {
  const [before, after] = [...photos].sort((a, b) =>
    a.takenAt.localeCompare(b.takenAt),
  );
  const [mode, setMode] = useState<Mode>('side');
  const [split, setSplit] = useState(50);
  const label = (key: 'photos.before' | 'photos.after', photo: PatientPhoto) =>
    t(key, { date: formatShortDate(photo.takenAt) });

  return (
    <section
      className="mt-3 rounded-2xl border border-line bg-white p-3"
      aria-label={t('photos.compareTitle')}
    >
      <div className="flex flex-wrap items-center gap-2">
        <div
          className="flex rounded-full border border-line"
          role="group"
          aria-label={t('photos.compareMode')}
        >
          {(['side', 'overlay'] as const).map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={mode === value}
              onClick={() => setMode(value)}
              className={`min-h-[44px] rounded-full px-4 ${mode === value ? 'bg-wine text-ivory' : 'text-ink'}`}
            >
              {value === 'side' ? t('photos.side') : t('photos.overlay')}
            </button>
          ))}
        </div>
        <button
          type="button"
          className={`${secondaryButton} ml-auto`}
          onClick={onClose}
        >
          {t('photos.closeCompare')}
        </button>
      </div>

      {mode === 'side' ? (
        <div className="mt-3 grid grid-cols-2 gap-2">
          {[
            { photo: before, text: label('photos.before', before) },
            { photo: after, text: label('photos.after', after) },
          ].map(({ photo, text }) => (
            <figure key={photo.id}>
              <img
                src={photo.url}
                alt={text}
                className="w-full rounded-xl object-contain"
              />
              <figcaption className="mt-1 text-center text-[14px] text-muted">
                {text}
              </figcaption>
            </figure>
          ))}
        </div>
      ) : (
        <div className="mt-3">
          <div className="relative overflow-hidden rounded-xl">
            <img
              src={before.url}
              alt={label('photos.before', before)}
              className="block w-full"
            />
            <img
              src={after.url}
              alt={label('photos.after', after)}
              className="absolute inset-0 h-full w-full object-cover"
              style={{ clipPath: `inset(0 0 0 ${split}%)` }}
            />
            <div
              aria-hidden="true"
              className="absolute inset-y-0 w-0.5 bg-ivory"
              style={{ left: `${split}%` }}
            />
          </div>
          <div className="mt-1 flex justify-between text-[14px] text-muted">
            <span>{label('photos.before', before)}</span>
            <span>{label('photos.after', after)}</span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            value={split}
            onChange={(event) => setSplit(Number(event.target.value))}
            aria-label={t('photos.split')}
            className="mt-2 w-full accent-wine"
          />
        </div>
      )}
    </section>
  );
}
