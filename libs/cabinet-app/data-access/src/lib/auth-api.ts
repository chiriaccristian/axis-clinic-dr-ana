import type { AuthConfig, SessionUser } from '@org/cabinet-models';
import { ApiError, apiRequest } from './api-client';

export const authApi = {
  config: () => apiRequest<AuthConfig>('/auth/config'),
  google: (credential: string) =>
    apiRequest<SessionUser>('/auth/google', {
      method: 'POST',
      body: { credential },
    }),
  /** The logged-in user, or null without a session. */
  me: async (): Promise<SessionUser | null> => {
    try {
      return await apiRequest<SessionUser>('/auth/me');
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) return null;
      throw err;
    }
  },
  logout: () => apiRequest<void>('/auth/logout', { method: 'POST' }),
};
