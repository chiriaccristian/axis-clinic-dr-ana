/** The part of Google Identity Services ("Sign in with Google") used here. */
export interface GoogleIdentityApi {
  accounts: {
    id: {
      initialize(options: {
        client_id: string;
        callback: (response: { credential: string }) => void;
      }): void;
      renderButton(
        parent: HTMLElement,
        options: {
          theme: 'outline' | 'filled_blue';
          size: 'large';
          text: 'signin_with' | 'continue_with';
          shape: 'pill' | 'rectangular';
          locale: string;
          width?: number;
        },
      ): void;
    };
  };
}

declare global {
  interface Window {
    google?: GoogleIdentityApi;
  }
}

export const GOOGLE_IDENTITY_SCRIPT = 'https://accounts.google.com/gsi/client';

/** Loads Google's script once and resolves with its API. */
export function loadGoogleIdentity(): Promise<GoogleIdentityApi> {
  return new Promise((resolve, reject) => {
    if (window.google) {
      resolve(window.google);
      return;
    }
    const script = document.createElement('script');
    script.src = GOOGLE_IDENTITY_SCRIPT;
    script.async = true;
    script.onload = () =>
      window.google
        ? resolve(window.google)
        : reject(new Error('Google Identity Services missing'));
    script.onerror = () => reject(new Error('Google Identity Services failed'));
    document.head.appendChild(script);
  });
}
