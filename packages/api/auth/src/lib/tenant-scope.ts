import {
  NotFoundError,
  ValidationError,
  tenants,
  type Db,
} from '@org/api-data';
import { eq } from 'drizzle-orm';
import { ForbiddenError, type SessionUser } from './auth.service';

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * The laboratory a CRM request works on. Managers and technicians always get
 * their own, whatever `tenantParam` says. A super admin belongs to none, so
 * they must name an existing one. `edit` refuses technicians, who only read.
 */
export async function resolveTenantId(
  db: Db,
  actor: SessionUser,
  tenantParam: unknown,
  access: 'read' | 'edit' = 'read',
): Promise<string> {
  if (access === 'edit' && actor.role === 'technician')
    throw new ForbiddenError();
  if (actor.role !== 'super_admin') {
    if (!actor.tenantId) throw new ForbiddenError();
    return actor.tenantId;
  }
  if (typeof tenantParam !== 'string' || tenantParam === '')
    throw new ValidationError('tenant_required');
  if (!UUID_PATTERN.test(tenantParam)) throw new NotFoundError('tenant');
  const [tenant] = await db
    .select({ id: tenants.id })
    .from(tenants)
    .where(eq(tenants.id, tenantParam));
  if (!tenant) throw new NotFoundError('tenant');
  return tenant.id;
}

export function isUuid(value: string): boolean {
  return UUID_PATTERN.test(value);
}
