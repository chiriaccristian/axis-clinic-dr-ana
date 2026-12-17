import { authApi, useSession } from '@org/dentaxlab-app-data-access-auth';
import { errorText, t } from '@org/dentaxlab-app-util-i18n';
import type { SessionUser, Tenant, UserSummary } from '@org/models';
import { useCallback, useState } from 'react';
import { ConfirmDeleteDialog } from './confirm-delete-dialog';
import { InviteForm } from './invite-form';
import { RenameTenantDialog } from './rename-tenant-dialog';
import { Notice } from './panel';
import { PersonalizationPanel } from './personalization-panel';
import { TenantsPanel } from './tenants-panel';
import { useAsync } from './use-async';
import { UsersTable } from './users-table';

interface UsersPageData {
  users: UserSummary[];
  /** Only loaded for a super admin. */
  tenants: Tenant[] | undefined;
}

type PendingDelete =
  | { kind: 'user'; user: UserSummary }
  | { kind: 'tenant'; tenant: Tenant; userCount: number };

/**
 * User management for super admins (all laboratories) and managers (own
 * laboratory), plus everyone's own personalization. A technician manages
 * no users, so they see only their personalization.
 */
export function UsersPage() {
  const { state } = useSession();
  if (state.status !== 'authenticated') return null;
  if (state.user.role === 'technician') return <PersonalizationOnly />;
  return <UsersPageContent actor={state.user} />;
}

function PersonalizationOnly() {
  return (
    <div className="grid gap-4 sm:gap-6">
      <h1 className="font-serif text-[28px] text-wine sm:text-[36px]">
        {t('personalization.title')}
      </h1>
      <PersonalizationPanel showTitle={false} />
    </div>
  );
}

function UsersPageContent({ actor }: { actor: SessionUser }) {
  const isSuperAdmin = actor.role === 'super_admin';
  const load = useCallback(async (): Promise<UsersPageData> => {
    const [users, tenants] = await Promise.all([
      authApi.listUsers(),
      isSuperAdmin ? authApi.listTenants() : Promise.resolve(undefined),
    ]);
    return { users, tenants };
  }, [isSuperAdmin]);
  const [data, reload] = useAsync(load);
  const [pending, setPending] = useState<PendingDelete | null>(null);
  const [renaming, setRenaming] = useState<Tenant | null>(null);

  return (
    <div className="grid gap-4 sm:gap-6">
      <h1 className="font-serif text-[28px] text-wine sm:text-[36px]">
        {t('users.title')}
      </h1>
      {data.status === 'loading' && (
        <p role="status" className="text-muted">
          {t('app.loading')}
        </p>
      )}
      {data.status === 'error' && (
        <Notice tone="error">{errorText(data.code)}</Notice>
      )}
      {data.status === 'ready' && (
        <>
          <section className="border border-line bg-ivory p-4 sm:p-6">
            <UsersTable
              users={data.data.users}
              tenants={data.data.tenants}
              currentUserId={actor.id}
              onDelete={
                isSuperAdmin
                  ? (user) => setPending({ kind: 'user', user })
                  : undefined
              }
            />
          </section>
          <div className="grid gap-4 sm:gap-6 lg:grid-cols-2">
            <InviteForm
              actor={actor}
              tenants={data.data.tenants ?? []}
              onInvited={reload}
            />
            {data.data.tenants && (
              <TenantsPanel
                tenants={data.data.tenants}
                onCreated={reload}
                onRename={setRenaming}
                onDelete={(tenant) =>
                  setPending({
                    kind: 'tenant',
                    tenant,
                    userCount: data.data.users.filter(
                      (user) => user.tenantId === tenant.id,
                    ).length,
                  })
                }
              />
            )}
          </div>
        </>
      )}
      <PersonalizationPanel />
      {renaming && (
        <RenameTenantDialog
          tenant={renaming}
          onCancel={() => setRenaming(null)}
          onDone={() => {
            setRenaming(null);
            reload();
          }}
        />
      )}
      {pending && (
        <ConfirmDeleteDialog
          {...deleteTexts(pending)}
          onConfirm={() =>
            pending.kind === 'user'
              ? authApi.deleteUser(pending.user.id)
              : authApi.deleteTenant(pending.tenant.id)
          }
          onCancel={() => setPending(null)}
          onDone={() => {
            setPending(null);
            reload();
          }}
        />
      )}
    </div>
  );
}

function deleteTexts(pending: PendingDelete): { title: string; body: string } {
  if (pending.kind === 'tenant') {
    return {
      title: t('tenants.deleteTitle'),
      body: t('tenants.deleteBody', {
        name: pending.tenant.name,
        users: pending.userCount,
      }),
    };
  }
  return {
    title:
      pending.user.role === 'manager'
        ? t('users.deleteTitle.manager')
        : t('users.deleteTitle'),
    body: t('users.deleteBody', {
      username: pending.user.username,
      email: pending.user.email,
    }),
  };
}
