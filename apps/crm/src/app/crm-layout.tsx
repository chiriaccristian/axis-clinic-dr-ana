import { useSession } from '@org/crm-data-access-auth';
import { Wordmark } from '@org/crm-feature-auth';
import { QuickActions } from '@org/crm-feature-works';
import { t } from '@org/crm-util-i18n';
import { Button } from '@org/ui';
import {
  NavLink,
  Outlet,
  ScrollRestoration,
  useNavigate,
} from 'react-router-dom';
import { THEME_CHOICES, useTheme } from './theme';

/**
 * Phones: the links form a bottom tab bar, within thumb reach.
 * From the `sm` breakpoint up they sit inline in the header.
 */
const navLinkClass = ({ isActive }: { isActive: boolean }) =>
  [
    'flex min-h-[56px] flex-1 flex-col items-center justify-center gap-1 text-[12px] font-medium',
    'sm:min-h-0 sm:flex-none sm:flex-row sm:text-[14px] sm:font-normal',
    isActive
      ? 'border-t-2 border-wine text-wine sm:border-0 sm:underline sm:underline-offset-4'
      : 'border-t-2 border-transparent text-muted hover:text-wine sm:border-0 sm:text-ink',
  ].join(' ');

function HomeIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-6 w-6 sm:hidden">
      <path
        d="M3 11.5 12 4l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function UsersIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-6 w-6 sm:hidden">
      <g fill="none" stroke="currentColor" strokeWidth="1.6">
        <circle cx="9" cy="8" r="3.5" />
        <path d="M2.5 20c.6-3.6 3.2-5.5 6.5-5.5s5.9 1.9 6.5 5.5" />
        <path d="M15.5 4.8a3.3 3.3 0 0 1 0 6.4M18 14.8c2 .7 3.2 2.4 3.5 5.2" />
      </g>
    </svg>
  );
}

function ServicesIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-6 w-6 sm:hidden">
      <g fill="none" stroke="currentColor" strokeWidth="1.6">
        <path d="M4 5h16M4 12h16M4 19h10" strokeLinecap="round" />
        <path d="M17.5 16.5h3M19 15v3" strokeLinecap="round" />
      </g>
    </svg>
  );
}

function WorksIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-6 w-6 sm:hidden">
      <g fill="none" stroke="currentColor" strokeWidth="1.6">
        <rect x="4.5" y="3.5" width="15" height="17" rx="1" />
        <path d="M8 8.5h8M8 12.5h8M8 16.5h5" strokeLinecap="round" />
      </g>
    </svg>
  );
}

function DoctorsIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-6 w-6 sm:hidden">
      <g fill="none" stroke="currentColor" strokeWidth="1.6">
        <circle cx="12" cy="7.5" r="3.5" />
        <path d="M5 20.5c.7-4 3.4-6 7-6s6.3 2 7 6" />
        <path d="M12 15.5v4M10 17.5h4" strokeLinecap="round" />
      </g>
    </svg>
  );
}

/** Shell for every page behind login: header, navigation, content. */
export function CrmLayout() {
  const { state, logout } = useSession();
  const navigate = useNavigate();
  if (state.status !== 'authenticated') return null;
  const { user } = state;
  const canManageUsers = user.role === 'super_admin' || user.role === 'manager';

  const onLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  return (
    <div className="min-h-dvh bg-blush">
      <header className="sticky top-0 z-[5] border-b border-line bg-ivory pt-[env(safe-area-inset-top)]">
        <div className="mx-auto flex max-w-[1200px] items-center justify-between gap-3 px-4 py-2 sm:gap-6 sm:py-4">
          <div className="flex min-w-0 items-center gap-6">
            {/* Phones: the laboratory name sits under "CRM"; wider: beside it. */}
            <span className="flex min-w-0 flex-col leading-tight sm:flex-row sm:items-baseline sm:gap-3">
              <Wordmark className="text-[22px] text-ink" />
              {user.tenantName && (
                <span className="truncate text-[13px] text-muted sm:border-l sm:border-line sm:pl-3 sm:text-[15px] sm:text-ink">
                  {user.tenantName}
                </span>
              )}
            </span>
            <nav
              aria-label={t('app.nav.label')}
              className="fixed inset-x-0 bottom-0 z-[5] flex border-t border-line bg-ivory pb-[env(safe-area-inset-bottom)] sm:static sm:gap-6 sm:border-0 sm:bg-transparent sm:pb-0"
            >
              <NavLink to="/" end className={navLinkClass}>
                <HomeIcon />
                {t('app.nav.home')}
              </NavLink>
              <NavLink to="/works" className={navLinkClass}>
                <WorksIcon />
                {t('app.nav.works')}
              </NavLink>
              <NavLink to="/services" className={navLinkClass}>
                <ServicesIcon />
                {t('app.nav.services')}
              </NavLink>
              <NavLink to="/doctors" className={navLinkClass}>
                <DoctorsIcon />
                {t('app.nav.doctors')}
              </NavLink>
              {canManageUsers && (
                <NavLink to="/users" className={navLinkClass}>
                  <UsersIcon />
                  {t('app.nav.users')}
                </NavLink>
              )}
            </nav>
          </div>
          <div className="flex min-w-0 items-center gap-3 text-[14px] sm:gap-4">
            <span className="min-w-0 truncate text-right leading-tight">
              {user.username}
              <span className="block text-[12px] text-muted sm:inline sm:text-[14px]">
                <span className="hidden sm:inline"> · </span>
                {t(`role.${user.role}`)}
              </span>
            </span>
            <Button
              variant="nav"
              onClick={onLogout}
              className="min-h-[44px] shrink-0 px-4 py-2"
            >
              {t('app.logout')}
            </Button>
          </div>
        </div>
      </header>
      {/* Bottom padding keeps content clear of the tab bar and the "+" button on phones. */}
      <main className="mx-auto max-w-[1200px] px-4 pt-5 pb-[calc(152px+env(safe-area-inset-bottom))] sm:py-8">
        <Outlet />
        {/* Each new page (a work, its form) starts at the top. */}
        <ScrollRestoration />
      </main>
      <QuickActions />
    </div>
  );
}

export function HomePage() {
  const { state } = useSession();
  if (state.status !== 'authenticated') return null;
  return (
    <section className="rounded-2xl border border-line bg-ivory p-5 sm:p-8">
      <h1 className="font-serif text-[28px] leading-tight text-wine sm:text-[36px]">
        {t('app.home.title', { username: state.user.username })}
      </h1>
      <p className="mt-3 text-muted">{t('app.home.body')}</p>
      <ThemeSwitch />
    </section>
  );
}

/** Light (default), dark, or follow the device: saved on this device. */
function ThemeSwitch() {
  const [choice, choose] = useTheme();
  return (
    <fieldset className="mt-6">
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

export function NotFoundPage() {
  return <p className="text-muted">{t('app.notFound')}</p>;
}
