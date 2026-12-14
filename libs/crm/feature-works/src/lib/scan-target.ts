const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const WORK_PATH = new RegExp(`^/works/(${UUID})/?$`, 'i');
const BARE_ID = new RegExp(`^${UUID}$`, 'i');

/**
 * The work a scanned QR code points to, or null when it is not a work label.
 *
 * Labels encode `<CRM origin>/works/<id>` (see `workUrl`). Only the path is
 * read, so a label printed on the test CRM still opens the work by its id;
 * nothing else in the code is used, which keeps a foreign QR harmless.
 */
export function workIdFromScan(text: string): string | null {
  const value = text.trim();
  if (BARE_ID.test(value)) return value.toLowerCase();
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  const match = WORK_PATH.exec(url.pathname);
  return match ? match[1].toLowerCase() : null;
}
