import {
  GOOGLE_IDENTITY_SCRIPT,
  loadGoogleIdentity,
  type GoogleIdentityApi,
} from './google-identity';

const api = { accounts: { id: {} } } as unknown as GoogleIdentityApi;

afterEach(() => {
  delete window.google;
  document.head.innerHTML = '';
});

function injectedScript(): HTMLScriptElement {
  const script = document.head.querySelector('script');
  if (!script) throw new Error('no script');
  return script;
}

describe('loadGoogleIdentity', () => {
  it('reuses the API when the script is already there', async () => {
    window.google = api;
    expect(await loadGoogleIdentity()).toBe(api);
    expect(document.head.querySelector('script')).toBeNull();
  });

  it('adds Google script once and resolves when it loads', async () => {
    const loading = loadGoogleIdentity();
    const script = injectedScript();
    expect(script.src).toBe(GOOGLE_IDENTITY_SCRIPT);
    expect(script.async).toBe(true);

    window.google = api;
    script.onload?.(new Event('load'));
    expect(await loading).toBe(api);
  });

  it('rejects when the script loads without the API or fails', async () => {
    const empty = loadGoogleIdentity();
    injectedScript().onload?.(new Event('load'));
    await expect(empty).rejects.toThrow('missing');

    document.head.innerHTML = '';
    const failed = loadGoogleIdentity();
    injectedScript().onerror?.(new Event('error'));
    await expect(failed).rejects.toThrow('failed');
  });
});
