/**
 * A CRM path inside the works pages. A super admin belongs to no laboratory,
 * so the one they work on travels as `?lab=`; everyone else needs nothing.
 */
export function worksPath(path: string, tenantId?: string): string {
  return tenantId ? `${path}?lab=${encodeURIComponent(tenantId)}` : path;
}
