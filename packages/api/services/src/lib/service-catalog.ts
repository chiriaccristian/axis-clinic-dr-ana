import { ForbiddenError, type SessionUser } from '@org/api-auth';
import {
  NotFoundError,
  ServicesRepository,
  ValidationError,
  tenants,
  type Db,
  type Service,
} from '@org/api-data';
import {
  PRICE_LIST_MAX_ITEMS,
  SERVICE_NAME_MAX,
  SERVICE_PRICE_MAX_BANI,
  cleanServiceName,
  planPriceListImport,
  serviceNameKey,
  validateServiceInput,
  type PriceListImportResult,
  type PriceListItem,
  type ServiceInput,
} from '@org/models';
import { eq } from 'drizzle-orm';

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * The laboratory's service catalog. Managers edit their own laboratory's
 * catalog, technicians only read it, and a super admin works on the
 * laboratory they name (`tenantId`), since they belong to none.
 */
export class ServiceCatalog {
  constructor(private readonly db: Db) {}

  async list(
    actor: SessionUser,
    tenantParam: unknown,
    options: { includeInactive?: boolean } = {},
  ): Promise<Service[]> {
    const tenantId = await this.resolveTenant(actor, tenantParam);
    // Inactive services are a catalog-editing concern.
    const includeInactive =
      options.includeInactive === true && actor.role !== 'technician';
    return new ServicesRepository(this.db).list(tenantId, { includeInactive });
  }

  async create(
    actor: SessionUser,
    tenantParam: unknown,
    body: unknown,
  ): Promise<Service> {
    const tenantId = await this.resolveTenant(actor, tenantParam, 'edit');
    const input = checked(validateServiceInput(body));
    const repo = new ServicesRepository(this.db);
    await this.assertNameFree(repo, tenantId, input.name ?? '');
    return repo.create(tenantId, {
      name: input.name ?? '',
      description: input.description ?? null,
      category: input.category ?? null,
      priceBani: input.priceBani ?? null,
    });
  }

  async update(
    actor: SessionUser,
    tenantParam: unknown,
    id: string,
    body: unknown,
  ): Promise<Service> {
    const tenantId = await this.resolveTenant(actor, tenantParam, 'edit');
    if (!UUID_PATTERN.test(id)) throw new NotFoundError('service');
    const patch = checked(validateServiceInput(body, { partial: true }));
    const repo = new ServicesRepository(this.db);
    if (patch.name !== undefined)
      await this.assertNameFree(repo, tenantId, patch.name, id);
    const updated = await repo.update(tenantId, id, patch);
    if (!updated) throw new NotFoundError('service');
    return updated;
  }

  /**
   * Applies a price list: services are matched by name (case and spacing
   * aside), known ones get the new price, unknown ones are created. All or
   * nothing, in one transaction.
   */
  async importPriceList(
    actor: SessionUser,
    tenantParam: unknown,
    body: unknown,
  ): Promise<PriceListImportResult> {
    const tenantId = await this.resolveTenant(actor, tenantParam, 'edit');
    const items = readItems(body);
    return this.db.transaction(async (tx) => {
      const repo = new ServicesRepository(tx);
      const catalog = await repo.list(tenantId, { includeInactive: true });
      const plan = planPriceListImport(catalog, items);
      for (const item of plan.create) await repo.create(tenantId, item);
      for (const { service, item } of plan.update)
        await repo.update(tenantId, service.id, {
          priceBani: item.priceBani,
          active: true,
        });
      return {
        created: plan.create.length,
        updated: plan.update.length,
        unchanged: plan.unchanged.length,
      };
    });
  }

  private async resolveTenant(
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
    const [tenant] = await this.db
      .select({ id: tenants.id })
      .from(tenants)
      .where(eq(tenants.id, tenantParam));
    if (!tenant) throw new NotFoundError('tenant');
    return tenant.id;
  }

  private async assertNameFree(
    repo: ServicesRepository,
    tenantId: string,
    name: string,
    exceptId?: string,
  ): Promise<void> {
    const key = serviceNameKey(name);
    const catalog = await repo.list(tenantId, { includeInactive: true });
    if (
      catalog.some((s) => s.id !== exceptId && serviceNameKey(s.name) === key)
    )
      throw new ValidationError('duplicate_name');
  }
}

function checked(
  result: ReturnType<typeof validateServiceInput>,
): Partial<ServiceInput> {
  if (!result.ok) throw new ValidationError(result.error);
  return result.value;
}

function readItems(body: unknown): PriceListItem[] {
  const raw =
    typeof body === 'object' && body !== null
      ? (body as Record<string, unknown>)['items']
      : undefined;
  if (!Array.isArray(raw) || raw.length === 0)
    throw new ValidationError('invalid_items');
  if (raw.length > PRICE_LIST_MAX_ITEMS)
    throw new ValidationError('too_many_items');
  return raw.map((entry: unknown) => {
    const item =
      typeof entry === 'object' && entry !== null
        ? (entry as Record<string, unknown>)
        : {};
    const name =
      typeof item['name'] === 'string' ? cleanServiceName(item['name']) : '';
    const price = item['priceBani'];
    if (name === '' || name.length > SERVICE_NAME_MAX)
      throw new ValidationError('invalid_items');
    if (
      typeof price !== 'number' ||
      !Number.isInteger(price) ||
      price < 0 ||
      price > SERVICE_PRICE_MAX_BANI
    )
      throw new ValidationError('invalid_items');
    return { name, priceBani: price };
  });
}
