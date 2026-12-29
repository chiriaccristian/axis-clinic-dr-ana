import {
  appointments,
  digestRuns,
  locations,
  procedures,
  tenants,
  type Db,
} from '@org/cabinet-api-data';
import {
  addDays,
  dateKey,
  PRACTICE_TIME_ZONE,
  range,
  type DigestSettings,
} from '@org/cabinet-models';
import { and, asc, desc, eq, gt, isNotNull, lt, ne } from 'drizzle-orm';
import { digestMessage, type DigestItem } from './digest-message';
import type { Mailer } from './mailer';

const dayTitle = new Intl.DateTimeFormat('ro-RO', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  timeZone: PRACTICE_TIME_ZONE,
});

export interface DigestResult {
  day: string;
  sent: number;
  skipped: number;
  failed: number;
}

/**
 * The evening e-mail: tomorrow's agenda (Bucharest) for every practice
 * with an address set and the e-mail not paused. Each practice gets at most one e-mail per day,
 * even when the scheduler calls again.
 */
export class DigestService {
  constructor(
    private readonly db: Db,
    private readonly mailer: Mailer,
    private readonly logError: (message: string) => void = () => undefined,
    /** How many recalls are due by `day` (a count: no patient is read). */
    private readonly recallsDue: (
      tenantId: string,
      day: string,
    ) => Promise<number> = async () => 0,
  ) {}

  /** Tomorrow's slots, cancelled ones left out. Patients are never read. */
  async items(tenantId: string, day: string): Promise<DigestItem[]> {
    const { from, to } = range(day, 1);
    return this.db
      .select({
        startsAt: appointments.startsAt,
        endsAt: appointments.endsAt,
        procedure: procedures.name,
        line: procedures.line,
        location: locations.name,
        address: locations.address,
        mapsUrl: locations.mapsUrl,
      })
      .from(appointments)
      .innerJoin(locations, eq(locations.id, appointments.locationId))
      .leftJoin(procedures, eq(procedures.id, appointments.procedureId))
      .where(
        and(
          eq(appointments.tenantId, tenantId),
          ne(appointments.status, 'cancelled'),
          lt(appointments.startsAt, new Date(to)),
          gt(appointments.endsAt, new Date(from)),
        ),
      )
      .orderBy(asc(appointments.startsAt));
  }

  async sendTomorrow(now: Date = new Date()): Promise<DigestResult> {
    const day = addDays(dateKey(now), 1);
    const title = dayTitle.format(
      new Date(range(day, 1).from).getTime() + 12 * 3_600_000,
    );
    const result: DigestResult = { day, sent: 0, skipped: 0, failed: 0 };
    const practices = await this.db
      .select({ id: tenants.id, email: tenants.digestEmail })
      .from(tenants)
      .where(
        and(isNotNull(tenants.digestEmail), eq(tenants.digestEnabled, true)),
      );

    for (const practice of practices) {
      const [done] = await this.db
        .select({ day: digestRuns.day })
        .from(digestRuns)
        .where(
          and(eq(digestRuns.tenantId, practice.id), eq(digestRuns.day, day)),
        );
      if (done) {
        result.skipped++;
        continue;
      }
      try {
        const message = digestMessage(
          title,
          await this.items(practice.id, day),
          await this.recallsDue(practice.id, day),
        );
        await this.mailer.send({ to: practice.email as string, ...message });
        await this.db.insert(digestRuns).values({ tenantId: practice.id, day });
        result.sent++;
      } catch (err) {
        // The practice id only: never the address or the agenda.
        this.logError(
          `digest failed for ${practice.id}: ${err instanceof Error ? err.message : 'unknown'}`,
        );
        result.failed++;
      }
    }
    return result;
  }

  /** The address and the last e-mail sent, for Settings. */
  async settings(tenantId: string): Promise<DigestSettings> {
    const [row] = await this.db
      .select({ email: tenants.digestEmail, enabled: tenants.digestEnabled })
      .from(tenants)
      .where(eq(tenants.id, tenantId));
    const [last] = await this.db
      .select({ day: digestRuns.day, sentAt: digestRuns.sentAt })
      .from(digestRuns)
      .where(eq(digestRuns.tenantId, tenantId))
      .orderBy(desc(digestRuns.sentAt))
      .limit(1);
    return {
      email: row?.email ?? null,
      enabled: row?.enabled ?? true,
      lastSentAt: last ? last.sentAt.toISOString() : null,
      lastDay: last?.day ?? null,
    };
  }

  async setEmail(tenantId: string, email: string | null): Promise<void> {
    await this.db
      .update(tenants)
      .set({ digestEmail: email })
      .where(eq(tenants.id, tenantId));
  }

  /** Pauses or resumes the e-mail; the address is kept either way. */
  async setEnabled(tenantId: string, enabled: boolean): Promise<void> {
    await this.db
      .update(tenants)
      .set({ digestEnabled: enabled })
      .where(eq(tenants.id, tenantId));
  }
}
