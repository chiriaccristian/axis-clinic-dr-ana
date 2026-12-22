/**
 * Where to go after login: a path inside the app, never another site
 * (`//evil.example` or `https://…`) and never back to the login page.
 */
export function safeRedirect(from: unknown): string {
  if (typeof from !== 'string') return '/';
  if (!from.startsWith('/') || from.startsWith('//')) return '/';
  if (from === '/login' || from.startsWith('/login?')) return '/';
  return from;
}
