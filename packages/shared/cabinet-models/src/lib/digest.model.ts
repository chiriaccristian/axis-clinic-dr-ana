import { addDays, dateKey, timeKey } from './zoned-time.js';

/** The evening e-mail as Settings shows it. */
export interface DigestSettings {
  /** Where it goes; null when none is set (nothing is sent). */
  email: string | null;
  /** False when the doctor paused it; the address stays saved. */
  enabled: boolean;
  /** When the last one went out (UTC ISO), null before the first. */
  lastSentAt: string | null;
  /** The agenda day the last one covered. */
  lastDay: string | null;
}

/**
 * The Bucharest date of the next 22:00 e-mail: tonight, unless 22:00 has
 * passed or tonight's e-mail (tomorrow's agenda) has already gone.
 */
export function nextDigestEvening(now: Date, lastDay: string | null): string {
  const today = dateKey(now);
  const tonightDone = timeKey(now) >= '22:00' || lastDay === addDays(today, 1);
  return tonightDone ? addDays(today, 1) : today;
}
