/**
 * The first line of an error and of its causes, for the server log. Drizzle
 * wraps driver errors and keeps the real reason in `cause`; later lines can
 * hold query parameters (personal data), so they are dropped.
 */
export function describeError(err: unknown): string {
  const parts: string[] = [];
  let current: unknown = err;
  while (current instanceof Error && parts.length < 5) {
    const code =
      'code' in current && typeof current.code === 'string'
        ? `${current.code}: `
        : '';
    parts.push(code + (current.message.split('\n')[0] || current.name));
    current = current.cause;
  }
  return parts.length > 0 ? parts.join(' <- ') : String(err);
}
