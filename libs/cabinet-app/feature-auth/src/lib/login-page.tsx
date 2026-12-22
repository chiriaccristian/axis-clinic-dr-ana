import { ApiError, authApi, useSession } from '@org/cabinet-app-data-access';
import { errorMessage, t } from '@org/cabinet-app-util-i18n';
import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { loadGoogleIdentity, type GoogleIdentityApi } from './google-identity';
import { safeRedirect } from './safe-redirect';

export interface LoginPageProps {
  /** Injected in tests; the real Google script otherwise. */
  loadGoogle?: () => Promise<GoogleIdentityApi>;
}

type ButtonState = 'loading' | 'ready' | 'unavailable';

export function LoginPage({ loadGoogle = loadGoogleIdentity }: LoginPageProps) {
  const { loginWithGoogle } = useSession();
  const navigate = useNavigate();
  const location = useLocation();
  const buttonRef = useRef<HTMLDivElement>(null);
  const [button, setButton] = useState<ButtonState>('loading');
  const [error, setError] = useState<string | null>(null);
  const from: unknown = (location.state as { from?: unknown } | null)?.from;

  useEffect(() => {
    let active = true;
    Promise.all([authApi.config(), loadGoogle()])
      .then(([config, google]) => {
        const parent = buttonRef.current;
        if (!active || !parent) return;
        google.accounts.id.initialize({
          client_id: config.googleClientId,
          callback: ({ credential }) => {
            setError(null);
            loginWithGoogle(credential)
              .then(() => navigate(safeRedirect(from), { replace: true }))
              .catch((err: unknown) =>
                setError(
                  errorMessage(err instanceof ApiError ? err.code : 'generic'),
                ),
              );
          },
        });
        google.accounts.id.renderButton(parent, {
          theme: 'outline',
          size: 'large',
          text: 'continue_with',
          shape: 'pill',
          locale: 'ro',
          width: 280,
        });
        setButton('ready');
      })
      .catch(() => {
        if (active) setButton('unavailable');
      });
    return () => {
      active = false;
    };
  }, [loadGoogle, loginWithGoogle, navigate, from]);

  return (
    <main className="flex min-h-dvh items-center justify-center bg-blush px-4">
      <section className="w-full max-w-sm rounded-2xl border border-line bg-ivory p-8 text-center">
        <img
          src="/logo.svg"
          alt=""
          width={58}
          height={80}
          className="mx-auto h-20 w-auto"
        />
        <h1 className="mt-4 font-serif text-[30px] text-wine">
          {t('login.title')}
        </h1>
        <p className="mt-2 text-muted">{t('login.intro')}</p>
        <div
          className="mt-6 flex min-h-[44px] justify-center"
          ref={buttonRef}
        />
        {button === 'loading' && (
          <p className="mt-2 text-muted">{t('login.loading')}</p>
        )}
        {button === 'unavailable' && (
          <p role="alert" className="mt-2 text-wine">
            {t('login.unavailable')}
          </p>
        )}
        {error && (
          <p role="alert" className="mt-4 text-wine">
            {error}
          </p>
        )}
      </section>
    </main>
  );
}
