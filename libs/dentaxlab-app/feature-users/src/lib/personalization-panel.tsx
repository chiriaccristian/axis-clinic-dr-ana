import { t } from '@org/dentaxlab-app-util-i18n';
import { THEME_CHOICES, useTheme } from './theme';

/**
 * The signed-in person's own settings, open to every role. Only the
 * appearance for now; more personal options will join it here.
 */
export function PersonalizationPanel({
  showTitle = true,
}: {
  showTitle?: boolean;
}) {
  return (
    <section
      aria-labelledby={showTitle ? 'personalization-title' : undefined}
      className="border border-line bg-ivory p-4 sm:p-6"
    >
      {showTitle && (
        <h2
          id="personalization-title"
          className="font-serif text-[22px] text-wine"
        >
          {t('personalization.title')}
        </h2>
      )}
      <p className={`text-[14px] text-muted ${showTitle ? 'mt-1' : ''}`}>
        {t('personalization.intro')}
      </p>
      <ThemeSwitch />
    </section>
  );
}

/** Light (default), dark, or follow the device: saved on this device. */
function ThemeSwitch() {
  const [choice, choose] = useTheme();
  return (
    <fieldset className="mt-4">
      <legend className="text-[13px] font-medium text-muted">
        {t('app.theme.label')}
      </legend>
      <div className="mt-2 inline-flex rounded-xl border border-line bg-blush p-1">
        {THEME_CHOICES.map((option) => (
          <label
            key={option}
            className={`flex min-h-[44px] cursor-pointer items-center rounded-lg px-4 text-[14px] font-medium whitespace-nowrap ${
              choice === option ? 'bg-ivory text-ink shadow-sm' : 'text-muted'
            }`}
          >
            <input
              type="radio"
              name="theme"
              value={option}
              checked={choice === option}
              onChange={() => choose(option)}
              className="sr-only"
            />
            {t(`app.theme.${option}`)}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
