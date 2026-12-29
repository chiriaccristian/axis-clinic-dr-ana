import {
  act,
  render,
  renderHook,
  screen,
  waitFor,
} from '@testing-library/react';
import type { ReactNode } from 'react';
import { jsonResponse } from '../test-utils';
import { SessionProvider, useSession } from './session';

vi.mock('@simplewebauthn/browser', () => ({
  browserSupportsWebAuthn: () => true,
  startAuthentication: async () => ({ id: 'cred' }),
  startRegistration: async () => ({ id: 'cred' }),
}));

const fetchMock = vi.fn<typeof fetch>();
const user = {
  id: 'u1',
  tenantId: 't1',
  role: 'owner',
  email: 'doctor@example.com',
  name: 'Dr. Test',
};

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => vi.unstubAllGlobals());

const wrapper = ({ children }: { children: ReactNode }) => (
  <SessionProvider>{children}</SessionProvider>
);

describe('SessionProvider', () => {
  it('starts loading, then knows the logged-in user', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { data: user }));
    const { result } = renderHook(() => useSession(), { wrapper });

    expect(result.current.state.status).toBe('loading');
    await waitFor(() =>
      expect(result.current.state).toEqual({ status: 'authenticated', user }),
    );
  });

  it('is anonymous without a session or when the API fails', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse(401, { error: { code: 'unauthenticated', message: 'x' } }),
    );
    const first = renderHook(() => useSession(), { wrapper });
    await waitFor(() =>
      expect(first.result.current.state.status).toBe('anonymous'),
    );

    fetchMock.mockRejectedValueOnce(new TypeError('offline'));
    const second = renderHook(() => useSession(), { wrapper });
    await waitFor(() =>
      expect(second.result.current.state.status).toBe('anonymous'),
    );
  });

  it('logs in with Google and logs out, even when logout fails', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse(401, { error: { code: 'unauthenticated', message: 'x' } }),
    );
    const { result } = renderHook(() => useSession(), { wrapper });
    await waitFor(() => expect(result.current.state.status).toBe('anonymous'));

    fetchMock.mockResolvedValueOnce(jsonResponse(200, { data: user }));
    await act(() => result.current.loginWithGoogle('cred'));
    expect(result.current.state).toEqual({ status: 'authenticated', user });

    fetchMock.mockRejectedValueOnce(new TypeError('offline'));
    await act(() => result.current.logout().catch(() => undefined));
    expect(result.current.state.status).toBe('anonymous');
  });

  it('logs in with a passkey', async () => {
    fetchMock
      .mockResolvedValueOnce(
        jsonResponse(401, { error: { code: 'unauthenticated', message: 'x' } }),
      )
      .mockResolvedValueOnce(jsonResponse(200, { data: { challenge: 'c' } }))
      .mockResolvedValueOnce(jsonResponse(200, { data: user }));
    const { result } = renderHook(() => useSession(), { wrapper });
    await waitFor(() => expect(result.current.state.status).toBe('anonymous'));

    await act(() => result.current.loginWithPasskey());
    expect(result.current.state).toEqual({ status: 'authenticated', user });
  });

  it('ignores a late answer after unmounting', async () => {
    let answer: (value: Response) => void = () => undefined;
    fetchMock.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    const { unmount } = render(<SessionProvider>ok</SessionProvider>);
    unmount();
    answer(jsonResponse(200, { data: user }));
    expect(screen.queryByText('ok')).toBeNull();
  });

  it('ignores a late failure after unmounting', async () => {
    let fail: (reason: unknown) => void = () => undefined;
    fetchMock.mockReturnValue(new Promise((_, reject) => (fail = reject)));
    const { unmount } = render(<SessionProvider>ok</SessionProvider>);
    unmount();
    fail(new TypeError('offline'));
    await Promise.resolve();
  });

  it('refuses to be used outside the provider', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(() => renderHook(() => useSession())).toThrow(
      'useSession must be used inside SessionProvider',
    );
  });
});
