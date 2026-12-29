import { asRecord, fail, ok, requiredText, type Parsed } from './validation.js';

/** A device that may log the user in, as Settings lists it. */
export interface PasskeyInfo {
  id: string;
  name: string;
  /** UTC ISO. */
  createdAt: string;
  /** UTC ISO; null until it is used to log in. */
  lastUsedAt: string | null;
}

export const PASSKEY_NAME_MAX = 60;

/** `{ name }` of a device: 1..60 characters. */
export function parsePasskeyName(input: unknown): Parsed<string> {
  const name = requiredText(asRecord(input)['name'], PASSKEY_NAME_MAX);
  return name === null ? fail('invalid_name') : ok(name);
}
