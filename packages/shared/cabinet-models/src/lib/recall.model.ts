import type { PracticeLine } from './catalog.model.js';
import { addDays, dateKey } from './zoned-time.js';

/**
 * A patient who should come back: their last done visit for a procedure
 * with a recall interval, and no later booking for it.
 */
export interface Recall {
  /** The done visit the recall follows. */
  appointmentId: string;
  /** Bucharest date (YYYY-MM-DD) on which the patient is due. */
  dueOn: string;
  lastVisitAt: string;
  patient: { id: string; lastName: string; firstName: string };
  procedure: { id: string; name: string; line: PracticeLine };
}

/** The Bucharest date that is `days` after the visit. */
export function recallDueOn(visitAt: string | Date, days: number): string {
  return addDays(dateKey(visitAt), days);
}
