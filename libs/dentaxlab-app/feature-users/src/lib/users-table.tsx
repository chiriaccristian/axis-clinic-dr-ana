import { formatDateTime, t } from '@org/dentaxlab-app-util-i18n';
import type { Tenant, UserSummary } from '@org/models';
import type { ReactNode } from 'react';

export function UsersTable({
  users,
  tenants,
  currentUserId,
  onDelete,
}: {
  users: UserSummary[];
  /** Given only to a super admin, who sees every laboratory. */
  tenants?: Tenant[];
  currentUserId?: string;
  /** Given only to a super admin; shows a delete button on every other user. */
  onDelete?: (user: UserSummary) => void;
}) {
  if (users.length === 0) {
    return <p className="mt-4 text-muted">{t('users.empty')}</p>;
  }
  const tenantName = (id: string | null) =>
    id === null
      ? t('users.platform')
      : (tenants?.find((tenant) => tenant.id === id)?.name ?? '—');

  return (
    // Phones: every row is a card and each cell shows its column name.
    // From `sm` up it is a normal table.
    <table className="mt-4 block w-full border-collapse text-left text-[14px] sm:table">
      <thead className="sr-only sm:not-sr-only sm:table-header-group">
        <tr className="border-b border-line text-[11px] tracking-[0.1em] text-muted uppercase">
          <th className="py-2 pr-4 font-normal">{t('users.col.username')}</th>
          <th className="py-2 pr-4 font-normal">{t('users.col.email')}</th>
          <th className="py-2 pr-4 font-normal">{t('users.col.role')}</th>
          {tenants && (
            <th className="py-2 pr-4 font-normal">{t('users.col.tenant')}</th>
          )}
          <th className="py-2 pr-4 font-normal">{t('users.col.status')}</th>
          <th className="py-2 pr-4 font-normal">{t('users.col.lastLogin')}</th>
          {onDelete && (
            <th className="py-2 font-normal">
              <span className="sr-only">{t('users.col.actions')}</span>
            </th>
          )}
        </tr>
      </thead>
      <tbody className="grid gap-3 sm:table-row-group">
        {users.map((user) => (
          <tr
            key={user.id}
            className="block border border-line bg-ivory p-4 sm:table-row sm:border-0 sm:border-b sm:bg-transparent sm:p-0"
          >
            <td className="block pb-2 font-serif text-[20px] text-wine sm:table-cell sm:py-2 sm:pr-4 sm:font-sans sm:text-[14px] sm:text-ink">
              {user.username}
            </td>
            <Cell label={t('users.col.email')} wrap>
              {user.email}
            </Cell>
            <Cell label={t('users.col.role')}>{t(`role.${user.role}`)}</Cell>
            {tenants && (
              <Cell label={t('users.col.tenant')}>
                {tenantName(user.tenantId)}
              </Cell>
            )}
            <Cell label={t('users.col.status')}>
              {t(`status.${user.status}`)}
            </Cell>
            <Cell label={t('users.col.lastLogin')}>
              {user.lastLoginAt
                ? formatDateTime(user.lastLoginAt)
                : t('users.never')}
            </Cell>
            {onDelete && (
              <td className="block pt-3 sm:table-cell sm:py-2 sm:text-right">
                {user.id !== currentUserId && (
                  <button
                    type="button"
                    onClick={() => onDelete(user)}
                    aria-label={t('users.deleteLabel', {
                      username: user.username,
                    })}
                    className="min-h-[44px] w-full cursor-pointer border border-wine bg-transparent px-4 text-[14px] text-wine sm:w-auto sm:min-h-0 sm:border-0 sm:px-0 sm:text-[13px] sm:underline"
                  >
                    {t('users.delete')}
                  </button>
                )}
              </td>
            )}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** A table cell that, on phones, shows its column name before the value. */
function Cell({
  label,
  wrap = false,
  children,
}: {
  label: string;
  /** For long values such as email addresses. */
  wrap?: boolean;
  children: ReactNode;
}) {
  return (
    <td className="flex justify-between gap-4 border-t border-line py-2 sm:table-cell sm:border-0 sm:pr-4">
      <span aria-hidden="true" className="shrink-0 text-muted sm:hidden">
        {label}
      </span>
      <span
        className={
          wrap
            ? 'min-w-0 text-right break-all sm:text-left sm:break-normal'
            : 'text-right sm:text-left'
        }
      >
        {children}
      </span>
    </td>
  );
}
