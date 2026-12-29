import { t, type MessageKey } from '@org/cabinet-app-util-i18n';
import type { PracticeProfile } from '@org/cabinet-models';
import type { KeyboardEvent, ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ConsentFormsSection } from './consent-forms-section';
import { DigestSection } from './digest-section';
import { LocationsSection } from './locations-section';
import { PasskeysSection } from './passkeys-section';
import { PracticeSection } from './practice-section';
import { SignatureSection } from './signature-section';
import { ProceduresSection } from './procedures-section';

/** The company and doctor printed at the top of the consent forms. */
const COMPANY_FIELDS: readonly (keyof PracticeProfile)[] = [
  'legalName',
  'taxId',
  'tradeRegister',
  'address',
  'phone',
  'doctorName',
  'doctorTitle',
];

/** How the practice signs the e-mail sent to the patient. */
const EMAIL_FIELDS: readonly (keyof PracticeProfile)[] = [
  'brandName',
  'contactEmail',
  'signOffName',
];

type Tab = {
  id: string;
  label: MessageKey;
  hint: MessageKey;
  panel: () => ReactNode;
};

const TABS: readonly Tab[] = [
  {
    id: 'practice',
    label: 'settings.tab.practice',
    hint: 'settings.tab.practiceHint',
    panel: () => (
      <>
        <p className="text-muted">{t('settings.intro')}</p>
        <LocationsSection />
        <ProceduresSection />
        <PasskeysSection />
      </>
    ),
  },
  {
    id: 'forms',
    label: 'settings.tab.forms',
    hint: 'settings.tab.formsHint',
    panel: () => (
      <>
        <ConsentFormsSection />
        <SignatureSection />
      </>
    ),
  },
  {
    id: 'emails',
    label: 'settings.tab.emails',
    hint: 'settings.tab.emailsHint',
    panel: () => (
      <>
        <DigestSection />
        <PracticeSection
          fields={EMAIL_FIELDS}
          title="settings.practice.emailTitle"
          intro="settings.practice.emailIntro"
        />
      </>
    ),
  },
  {
    id: 'company',
    label: 'settings.tab.company',
    hint: 'settings.tab.companyHint',
    panel: () => (
      <PracticeSection
        fields={COMPANY_FIELDS}
        title="settings.practice.title"
        intro="settings.practice.intro"
      />
    ),
  },
];

const tabId = (id: string) => `settings-tab-${id}`;
const panelId = (id: string) => `settings-panel-${id}`;

/**
 * Settings in four tabs, one shown at a time. Phones: a row of pills under
 * the title. From `md` up: a side menu with a hint under each tab. The open
 * tab is kept in the address (`?tab=`), so going back returns to it.
 */
export function SettingsPage() {
  const [params, setParams] = useSearchParams();
  const index = Math.max(
    0,
    TABS.findIndex((tab) => tab.id === params.get('tab')),
  );
  const current = TABS[index];

  function open(next: number) {
    const tab = TABS[(next + TABS.length) % TABS.length];
    setParams(tab === TABS[0] ? {} : { tab: tab.id }, { replace: true });
    document.getElementById(tabId(tab.id))?.focus();
  }

  function onKeyDown(event: KeyboardEvent) {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[
      event.key
    ];
    if (step === undefined) return;
    event.preventDefault();
    open(index + step);
  }

  return (
    <div className="md:flex md:items-start md:gap-8">
      <div className="md:w-60 md:shrink-0">
        <h1 className="font-serif text-[30px] text-wine">
          {t('page.settings.title')}
        </h1>
        <div
          role="tablist"
          aria-label={t('settings.tabs')}
          onKeyDown={onKeyDown}
          className="-mx-4 mt-3 flex gap-2 overflow-x-auto px-4 pb-1 md:mx-0 md:flex-col md:gap-1 md:overflow-visible md:px-0"
        >
          {TABS.map((tab, i) => {
            const selected = i === index;
            return (
              <button
                key={tab.id}
                id={tabId(tab.id)}
                type="button"
                role="tab"
                aria-selected={selected}
                aria-controls={panelId(tab.id)}
                tabIndex={selected ? 0 : -1}
                onClick={() => open(i)}
                className={[
                  'min-h-[44px] shrink-0 rounded-full border px-4 text-[15px] font-semibold',
                  'md:rounded-xl md:border-0 md:px-4 md:py-2 md:text-left',
                  selected
                    ? 'border-wine bg-wine text-ivory md:bg-ivory md:text-wine md:shadow-[inset_3px_0_0_var(--color-wine)]'
                    : 'border-line bg-ivory text-ink md:bg-transparent md:hover:bg-ivory',
                ].join(' ')}
              >
                {t(tab.label)}
                <span className="hidden text-[13px] font-medium text-muted md:block">
                  {t(tab.hint)}
                </span>
              </button>
            );
          })}
        </div>
      </div>
      <div
        role="tabpanel"
        id={panelId(current.id)}
        aria-labelledby={tabId(current.id)}
        className="mt-6 min-w-0 flex-1 md:mt-3"
      >
        {current.panel()}
      </div>
    </div>
  );
}
