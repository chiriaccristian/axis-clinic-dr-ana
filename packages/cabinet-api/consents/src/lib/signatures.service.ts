import {
  AuditRepository,
  userSignatures,
  type Db,
} from '@org/cabinet-api-data';
import type { SignatureSettings } from '@org/cabinet-models';
import { and, eq } from 'drizzle-orm';
import type { ConsentCrypto } from './consent-crypto';

/** Who is acting: every query is scoped to the tenant and the user. */
export interface SignatureOwner {
  tenantId: string;
  userId: string;
}

const binding = (owner: SignatureOwner) =>
  `signature:${owner.tenantId}:${owner.userId}`;

/**
 * Each user's own signature. Only its owner reads, replaces or removes
 * it; changes are audited (ids only).
 */
export class SignaturesService {
  private readonly audit: AuditRepository;

  constructor(
    private readonly db: Db,
    private readonly crypto: ConsentCrypto,
  ) {
    this.audit = new AuditRepository(db);
  }

  async get(owner: SignatureOwner): Promise<SignatureSettings> {
    const [row] = await this.db
      .select()
      .from(userSignatures)
      .where(
        and(
          eq(userSignatures.tenantId, owner.tenantId),
          eq(userSignatures.userId, owner.userId),
        ),
      );
    if (!row) return { image: null, updatedAt: null };
    return {
      image: this.crypto.open(row.image, binding(owner)),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  async set(owner: SignatureOwner, image: string): Promise<SignatureSettings> {
    const sealed = this.crypto.seal(image, binding(owner));
    await this.db
      .insert(userSignatures)
      .values({ ...owner, image: sealed })
      .onConflictDoUpdate({
        target: userSignatures.userId,
        set: { image: sealed, updatedAt: new Date() },
      });
    await this.record(owner, 'update');
    return this.get(owner);
  }

  async remove(owner: SignatureOwner): Promise<void> {
    await this.db
      .delete(userSignatures)
      .where(
        and(
          eq(userSignatures.tenantId, owner.tenantId),
          eq(userSignatures.userId, owner.userId),
        ),
      );
    await this.record(owner, 'delete');
  }

  private record(owner: SignatureOwner, action: 'update' | 'delete') {
    return this.audit.record({
      tenantId: owner.tenantId,
      actorId: owner.userId,
      action,
      entityType: 'signature',
      entityId: owner.userId,
    });
  }
}
