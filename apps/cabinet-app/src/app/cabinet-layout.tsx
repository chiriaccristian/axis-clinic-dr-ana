import { useDoctorName, useSession } from '@org/cabinet-app-data-access';
import { t, type MessageKey } from '@org/cabinet-app-util-i18n';
import type { ReactNode } from 'react';
import { Link, NavLink, Outlet, ScrollRestoration } from 'react-router-dom';
import { CalendarIcon, MoneyIcon, PatientsIcon, SettingsIcon } from './icons';

/**
 * Phones: the links form a bottom tab bar, within thumb reach.
 * From the `sm` breakpoint up they sit inline in the header.
 */
const navLinkClass = ({ isActive }: { isActive: boolean }) =>
  [
    'flex min-h-[56px] flex-1 flex-col items-center justify-center gap-1 text-[12px] font-medium',
    'sm:min-h-0 sm:flex-none sm:flex-row sm:text-[15px]',
    isActive
      ? 'border-t-2 border-wine text-wine sm:border-0 sm:underline sm:underline-offset-4'
      : 'border-t-2 border-transparent text-muted hover:text-wine sm:border-0 sm:text-ink',
  ].join(' ');

const links: { to: string; label: MessageKey; icon: ReactNode }[] = [
  { to: '/', label: 'nav.agenda', icon: <CalendarIcon /> },
  { to: '/patients', label: 'nav.patients', icon: <PatientsIcon /> },
  { to: '/money', label: 'nav.money', icon: <MoneyIcon /> },
  { to: '/settings', label: 'nav.settings', icon: <SettingsIcon /> },
];

export function CabinetLayout() {
  const { logout } = useSession();
  const doctorName = useDoctorName();
  return (
    <div className="min-h-dvh bg-blush pb-[calc(56px+env(safe-area-inset-bottom))] text-ink sm:pb-0">
      <header className="border-b border-line bg-ivory">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3">
          {/*
            The drana.ro sign without its text; the link is named by its alt.
            A tap reloads the app from the agenda, with fresh data and the
            newest version (Cristian, 2026-12-29).
          */}
          <Link
            to="/"
            reloadDocument

            className="flex min-w-0 items-center gap-3"
          >
            <img
              src="/logo.svg"
              alt={t('app.name')}
              width={41}
              height={56}
              className="h-14 w-auto shrink-0"
            />
            {/* As under the signature: Settings › Profil › doctor's name. */}
            {doctorName && (
              <span className="truncate font-serif text-[20px] text-wine sm:text-[22px]">
                {doctorName}
              </span>
            )}
          </Link>
          <nav
            aria-label={t('nav.label')}
            className="fixed inset-x-0 bottom-0 z-20 flex border-t print:hidden border-line bg-ivory pb-[env(safe-area-inset-bottom)] sm:static sm:ml-auto sm:gap-6 sm:border-0 sm:pb-0"
          >
            {links.map((link) => (
              <NavLink
                key={link.to}
                to={link.to}
                end={link.to === '/'}
                className={navLinkClass}
              >
                {link.icon}
                {t(link.label)}
              </NavLink>
            ))}
          </nav>
          <button
            type="button"
            onClick={() => void logout()}
            className="min-h-[44px] shrink-0 px-2 text-[15px] text-muted hover:text-wine sm:ml-6"
          >
            {t('session.logout')}
          </button>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-6">
        <Outlet />
      </main>
      <ScrollRestoration />
    </div>
  );
}

export function NotFoundPage() {
  return (
    <section>
      <h1 className="font-serif text-[30px] text-wine">
        {t('notFound.title')}
      </h1>
      <Link to="/" className="mt-4 inline-block text-wine underline">
        {t('notFound.back')}
      </Link>
    </section>
  );
}
