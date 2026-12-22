import { useSession } from '@org/cabinet-app-data-access';
import { t } from '@org/cabinet-app-util-i18n';
import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';

/** Shows its children to a logged-in user; sends others to /login. */
export function RequireAuth({ children }: { children: ReactNode }) {
  const { state } = useSession();
  const location = useLocation();

  if (state.status === 'loading') {
    return <p className="p-6 text-center text-muted">{t('session.loading')}</p>;
  }
  if (state.status === 'anonymous') {
    const from = `${location.pathname}${location.search}`;
    return <Navigate to="/login" replace state={{ from }} />;
  }
  return children;
}
