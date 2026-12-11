import { formatDateTime, t } from '@org/crm-util-i18n';
import type { Tenant, UserSummary } from '@org/models';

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
    <div className="mt-4 overflow-x-auto">
      <table className="w-full border-collapse text-left text-[14px]">
        <thead>
          <tr className="border-b border-line text-[11px] tracking-[0.1em] text-muted uppercase">
            <th className="py-2 pr-4 font-normal">{t('users.col.username')}</th>
            <th className="py-2 pr-4 font-normal">{t('users.col.email')}</th>
            <th className="py-2 pr-4 font-normal">{t('users.col.role')}</th>
            {tenants && (
              <th className="py-2 pr-4 font-normal">{t('users.col.tenant')}</th>
            )}
            <th className="py-2 pr-4 font-normal">{t('users.col.status')}</th>
            <th className="py-2 pr-4 font-normal">
              {t('users.col.lastLogin')}
            </th>
            {onDelete && (
              <th className="py-2 font-normal">
                <span className="sr-only">{t('users.col.actions')}</span>
              </th>
            )}
          </tr>
        </thead>
        <tbody>
          {users.map((user) => (
            <tr key={user.id} className="border-b border-line">
              <td className="py-2 pr-4">{user.username}</td>
              <td className="py-2 pr-4">{user.email}</td>
              <td className="py-2 pr-4">{t(`role.${user.role}`)}</td>
              {tenants && (
                <td className="py-2 pr-4">{tenantName(user.tenantId)}</td>
              )}
              <td className="py-2 pr-4">{t(`status.${user.status}`)}</td>
              <td className="py-2 pr-4">
                {user.lastLoginAt
                  ? formatDateTime(user.lastLoginAt)
                  : t('users.never')}
              </td>
              {onDelete && (
                <td className="py-2 text-right">
                  {user.id !== currentUserId && (
                    <button
                      type="button"
                      onClick={() => onDelete(user)}
                      aria-label={t('users.deleteLabel', {
                        username: user.username,
                      })}
                      className="cursor-pointer border-0 bg-transparent text-[13px] text-wine underline"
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
    </div>
  );
}
