import {
  ApiError,
  authApi,
  passkeysApi,
  useSession,
} from '@org/cabinet-app-data-access';
import { errorMessage, t } from '@org/cabinet-app-util-i18n';
import type { AuthConfig } from '@org/cabinet-models';
import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { loadGoogleIdentity, type GoogleIdentityApi } from './google-identity';
import { safeRedirect } from './safe-redirect';

export interface LoginPageProps {
  /** Injected in tests; the real Google script otherwise. */
  loadGoogle?: () => Promise<GoogleIdentityApi>;
}

type ButtonState = 'loading' | 'ready' | 'unavailable';

const codeOf = (err: unknown) =>
  err instanceof ApiError ? err.code : 'generic';

export function LoginPage({ loadGoogle = loadGoogleIdentity }: LoginPageProps) {
  const { loginWithGoogle, loginWithPasskey } = useSession();
  const navigate = useNavigate();
  const location = useLocation();
  const buttonRef = useRef<HTMLDivElement>(null);
  const [config, setConfig] = useState<AuthConfig | null>(null);
  const [button, setButton] = useState<ButtonState>('loading');
  const [error, setError] = useState<string | null>(null);
  const [passkeyBusy, setPasskeyBusy] = useState(false);
  const from: unknown = (location.state as { from?: unknown } | null)?.from;

  useEffect(() => {
    let active = true;
    authApi
      .config()
      .then((value) => active && setConfig(value))
      .catch(() => active && setButton('unavailable'));
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!config) return;
    let active = true;
    loadGoogle()
      .then((google) => {
        const parent = buttonRef.current;
        if (!active || !parent) return;
        google.accounts.id.initialize({
          client_id: config.googleClientId,
          callback: ({ credential }) => {
            setError(null);
            loginWithGoogle(credential)
              .then(() => navigate(safeRedirect(from), { replace: true }))
              .catch((err: unknown) => setError(errorMessage(codeOf(err))));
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
  }, [config, loadGoogle, loginWithGoogle, navigate, from]);

  const passkeys = Boolean(config?.passkeys) && passkeysApi.supported();

  function loginPasskey() {
    setError(null);
    setPasskeyBusy(true);
    loginWithPasskey()
      .then(() => navigate(safeRedirect(from), { replace: true }))
      .catch((err: unknown) => {
        const code = codeOf(err);
        setError(
          code === 'passkey_cancelled'
            ? t('login.passkeyCancelled')
            : errorMessage(code),
        );
        setPasskeyBusy(false);
      });
  }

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
        <p className="mt-2 text-muted">
          {passkeys ? t('login.introPasskey') : t('login.intro')}
        </p>
        {passkeys && (
          <>
            <button
              type="button"
              onClick={loginPasskey}
              disabled={passkeyBusy}
              className="mx-auto mt-6 flex min-h-[48px] w-[280px] max-w-full items-center justify-center gap-2 rounded-full bg-wine px-5 font-semibold text-ivory disabled:opacity-60"
            >
              <FingerprintIcon />
              {passkeyBusy ? t('login.passkeyBusy') : t('login.passkey')}
            </button>
            <p className="mt-4 text-[15px] text-muted">{t('login.or')}</p>
          </>
        )}
        <div
          className={`${passkeys ? 'mt-4' : 'mt-6'} flex min-h-[44px] justify-center`}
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

function FingerprintIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      width={22}
      height={22}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinecap="round"
    >
      <path d="M12 11v3a8 8 0 0 1-1.5 4.7" />
      <path d="M8.5 9.5A4 4 0 0 1 16 11v2a12 12 0 0 1-.6 3.8" />
      <path d="M5.6 8A7 7 0 0 1 19 11v1.5" />
      <path d="M8 13.5a14 14 0 0 1-1.4 5" />
      <path d="M4.6 15.5A10 10 0 0 0 5 11a7 7 0 0 1 .6-3" />
    </svg>
  );
}
