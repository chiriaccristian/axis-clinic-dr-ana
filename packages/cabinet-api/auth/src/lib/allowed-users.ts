import type { Role } from '@org/cabinet-models';

export type { Role };

export interface AllowedUser {
  email: string;
  role: Role;
}

const ROLES: readonly string[] = ['owner', 'admin'];
const EMAIL = /^[^\s@,:]+@[^\s@,:]+\.[^\s@,:]+$/;

/**
 * Reads the accounts that may log in from `CABINET_USERS`, written as
 * `owner:doctor@example.com,admin:assistant@example.com`. Addresses are
 * kept lowercase. Throws on a malformed entry so a typo stops the start-up.
 */
export function parseAllowedUsers(value: string | undefined): AllowedUser[] {
  if (!value?.trim()) return [];
  return value.split(',').map((entry) => {
    const [role, email, ...rest] = entry.trim().split(':');
    if (rest.length > 0 || !ROLES.includes(role) || !EMAIL.test(email ?? '')) {
      throw new Error(
        'CABINET_USERS entries must look like owner:name@example.com',
      );
    }
    return { role: role as Role, email: email.toLowerCase() };
  });
}
