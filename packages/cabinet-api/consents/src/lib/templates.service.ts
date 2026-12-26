import {
  AuditRepository,
  consentTemplates,
  consentTemplateVersions,
  type Db,
} from '@org/cabinet-api-data';
import type {
  ConsentTemplate,
  ConsentTemplateBody,
  ConsentTemplateDetail,
  ConsentTemplateInput,
} from '@org/cabinet-models';
import { and, asc, desc, eq } from 'drizzle-orm';
import { createHash } from 'node:crypto';
import type { SignatureOwner } from './signatures.service';

/** SHA-256 (hex) of the body as parsed: the same form gives the same hash. */
export function bodyHash(body: ConsentTemplateBody): string {
  return createHash('sha256').update(JSON.stringify(body)).digest('hex');
}

type Actor = SignatureOwner;

/**
 * The practice's consent forms and their versions. A changed text becomes
 * a new version; old versions stay, since signed documents point at them.
 */
export class TemplatesService {
  private readonly audit: AuditRepository;

  constructor(private readonly db: Db) {
    this.audit = new AuditRepository(db);
  }

  /** Every form with its latest version, active ones first, then by name. */
  async list(tenantId: string): Promise<ConsentTemplate[]> {
    const rows = await this.db
      .select({
        template: consentTemplates,
        version: consentTemplateVersions,
      })
      .from(consentTemplates)
      .innerJoin(
        consentTemplateVersions,
        eq(consentTemplateVersions.templateId, consentTemplates.id),
      )
      .where(eq(consentTemplates.tenantId, tenantId))
      .orderBy(
        desc(consentTemplates.active),
        asc(consentTemplates.name),
        desc(consentTemplateVersions.version),
      );
    const latest = new Map<string, ConsentTemplate>();
    for (const { template, version } of rows)
      if (!latest.has(template.id))
        latest.set(template.id, {
          id: template.id,
          key: template.key,
          name: template.name,
          active: template.active,
          version: version.version,
          versionId: version.id,
          sha256: version.sha256,
          publishedAt: version.publishedAt.toISOString(),
        });
    return [...latest.values()];
  }

  /** The latest version with its body; null when not in this practice. */
  async get(
    tenantId: string,
    id: string,
  ): Promise<ConsentTemplateDetail | null> {
    const [row] = await this.db
      .select({
        template: consentTemplates,
        version: consentTemplateVersions,
      })
      .from(consentTemplates)
      .innerJoin(
        consentTemplateVersions,
        eq(consentTemplateVersions.templateId, consentTemplates.id),
      )
      .where(
        and(
          eq(consentTemplates.tenantId, tenantId),
          eq(consentTemplates.id, id),
        ),
      )
      .orderBy(desc(consentTemplateVersions.version))
      .limit(1);
    if (!row) return null;
    const { template, version } = row;
    return {
      id: template.id,
      key: template.key,
      name: template.name,
      active: template.active,
      version: version.version,
      versionId: version.id,
      sha256: version.sha256,
      publishedAt: version.publishedAt.toISOString(),
      body: version.body as ConsentTemplateBody,
    };
  }

  /**
   * Adds a form, or a new version of the form with the same key. The same
   * body again publishes nothing; the name follows the latest import.
   */
  async import(
    actor: Actor,
    input: ConsentTemplateInput,
  ): Promise<ConsentTemplateDetail> {
    const sha256 = bodyHash(input.body);
    const id = await this.db.transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(consentTemplates)
        .where(
          and(
            eq(consentTemplates.tenantId, actor.tenantId),
            eq(consentTemplates.key, input.key),
          ),
        );
      const [template] = existing
        ? await tx
            .update(consentTemplates)
            .set({ name: input.name })
            .where(eq(consentTemplates.id, existing.id))
            .returning()
        : await tx
            .insert(consentTemplates)
            .values({
              tenantId: actor.tenantId,
              key: input.key,
              name: input.name,
            })
            .returning();
      const [last] = await tx
        .select()
        .from(consentTemplateVersions)
        .where(eq(consentTemplateVersions.templateId, template.id))
        .orderBy(desc(consentTemplateVersions.version))
        .limit(1);
      if (last?.sha256 !== sha256)
        await tx.insert(consentTemplateVersions).values({
          tenantId: actor.tenantId,
          templateId: template.id,
          version: (last?.version ?? 0) + 1,
          body: input.body,
          sha256,
          createdBy: actor.userId,
        });
      return template.id;
    });
    await this.record(actor, 'update', id);
    return (await this.get(actor.tenantId, id)) as ConsentTemplateDetail;
  }

  /** Hides or shows a form in "Consimțământ nou"; null when not found. */
  async setActive(
    actor: Actor,
    id: string,
    active: boolean,
  ): Promise<ConsentTemplateDetail | null> {
    const [row] = await this.db
      .update(consentTemplates)
      .set({ active })
      .where(
        and(
          eq(consentTemplates.tenantId, actor.tenantId),
          eq(consentTemplates.id, id),
        ),
      )
      .returning({ id: consentTemplates.id });
    if (!row) return null;
    await this.record(actor, 'update', id);
    return this.get(actor.tenantId, id);
  }

  private record(actor: Actor, action: 'update', entityId: string) {
    return this.audit.record({
      tenantId: actor.tenantId,
      actorId: actor.userId,
      action,
      entityType: 'consent_template',
      entityId,
    });
  }
}
