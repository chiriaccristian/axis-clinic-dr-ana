import { t } from '@org/cabinet-app-util-i18n';
import { ConsentFormsSection } from './consent-forms-section';
import { DigestSection } from './digest-section';
import { LocationsSection } from './locations-section';
import { PracticeSection } from './practice-section';
import { SignatureSection } from './signature-section';
import { ProceduresSection } from './procedures-section';

/** Where Dr. Ana works and what she does there. */
export function SettingsPage() {
  return (
    <div>
      <h1 className="font-serif text-[30px] text-wine">
        {t('page.settings.title')}
      </h1>
      <p className="mt-2 text-muted">{t('settings.intro')}</p>
      <LocationsSection />
      <ProceduresSection />
      <DigestSection />
      <PracticeSection />
      <SignatureSection />
      <ConsentFormsSection />
    </div>
  );
}
