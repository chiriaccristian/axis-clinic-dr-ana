import type {
  CatalogService,
  PriceListImportResult,
  PriceListItem,
  ServiceInput,
} from '@org/models';
import { apiRequest } from './api-client';

/** `tenantId` is needed only by a super admin, who belongs to no laboratory. */
function path(base: string, tenantId?: string, all?: boolean): string {
  const params = new URLSearchParams();
  if (tenantId) params.set('tenantId', tenantId);
  if (all) params.set('all', '1');
  const query = params.toString();
  return query ? `${base}?${query}` : base;
}

export const servicesApi = {
  list: (options: { tenantId?: string; includeInactive?: boolean } = {}) =>
    apiRequest<CatalogService[]>(
      path('/services', options.tenantId, options.includeInactive),
    ),

  create: (input: ServiceInput, tenantId?: string) =>
    apiRequest<CatalogService>(path('/services', tenantId), {
      method: 'POST',
      body: input,
    }),

  update: (id: string, patch: Partial<ServiceInput>, tenantId?: string) =>
    apiRequest<CatalogService>(
      path(`/services/${encodeURIComponent(id)}`, tenantId),
      { method: 'PUT', body: patch },
    ),

  importPriceList: (items: PriceListItem[], tenantId?: string) =>
    apiRequest<PriceListImportResult>(path('/services/import', tenantId), {
      method: 'POST',
      body: { items },
    }),
};
