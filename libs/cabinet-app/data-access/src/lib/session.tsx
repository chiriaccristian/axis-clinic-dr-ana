import type { SessionUser } from '@org/cabinet-models';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { authApi } from './auth-api';
import { passkeysApi } from './passkeys-api';

export type SessionState =
  | { status: 'loading' }
  | { status: 'anonymous' }
  | { status: 'authenticated'; user: SessionUser };

export interface SessionContextValue {
  state: SessionState;
  /** Exchanges a Google credential for a session. */
  loginWithGoogle: (credential: string) => Promise<SessionUser>;
  /** Logs in with this device's fingerprint or Face ID. */
  loginWithPasskey: () => Promise<SessionUser>;
  logout: () => Promise<void>;
}

const SessionContext = createContext<SessionContextValue | null>(null);

/** Loads the current session once and keeps it in sync with login/logout. */
export function SessionProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<SessionState>({ status: 'loading' });

  useEffect(() => {
    let active = true;
    authApi
      .me()
      .then((user) => {
        if (active)
          setState(
            user ? { status: 'authenticated', user } : { status: 'anonymous' },
          );
      })
      .catch(() => {
        if (active) setState({ status: 'anonymous' });
      });
    return () => {
      active = false;
    };
  }, []);

  const loginWithGoogle = useCallback(async (credential: string) => {
    const user = await authApi.google(credential);
    setState({ status: 'authenticated', user });
    return user;
  }, []);

  const loginWithPasskey = useCallback(async () => {
    const user = await passkeysApi.login();
    setState({ status: 'authenticated', user });
    return user;
  }, []);

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } finally {
      setState({ status: 'anonymous' });
    }
  }, []);

  const value = useMemo(
    () => ({ state, loginWithGoogle, loginWithPasskey, logout }),
    [state, loginWithGoogle, loginWithPasskey, logout],
  );
  return (
    <SessionContext.Provider value={value}>{children}</SessionContext.Provider>
  );
}

export function useSession(): SessionContextValue {
  const value = useContext(SessionContext);
  if (!value) throw new Error('useSession must be used inside SessionProvider');
  return value;
}
