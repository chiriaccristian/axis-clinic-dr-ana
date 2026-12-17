import { authApi } from '@org/dentaxlab-app-data-access-auth';
import { errorText, t } from '@org/dentaxlab-app-util-i18n';
import type { InvitationResult, Role, SessionUser, Tenant } from '@org/models';
import { Button, Form, SelectField, TextField } from '@org/ui';
import { useCallback, useState, type FormEvent } from 'react';
import { Notice, Panel } from './panel';
import { Toast, type ToastMessage } from './toast';
import { errorCode } from './use-async';

/** Roles each role may invite; mirrors the rule enforced by the API. */
const INVITABLE: Record<Role, readonly Role[]> = {
  super_admin: ['manager', 'technician', 'super_admin'],
  manager: ['manager', 'technician'],
  technician: [],
};

export function InviteForm({
  actor,
  tenants,
  onInvited,
}: {
  actor: SessionUser;
  /** Practices a super admin can invite into; unused for a manager. */
  tenants: Tenant[];
  onInvited: () => void;
}) {
  const roles = INVITABLE[actor.role];
  const [role, setRole] = useState<Role>(roles[0] ?? 'technician');
  const [result, setResult] = useState<InvitationResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [copied, setCopied] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const closeToast = useCallback(() => setToast(null), []);

  const needsTenant = actor.role === 'super_admin' && role !== 'super_admin';

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    setError(null);
    setResult(null);
    setCopied(false);
    setToast(null);
    setSubmitting(true);
    const email = String(form.get('email')).trim();
    try {
      const invitation = await authApi.createInvitation({
        email,
        role,
        tenantId: needsTenant
          ? String(form.get('tenantId') || '') || null
          : null,
      });
      setResult(invitation);
      if (invitation.emailed) {
        setToast({
          tone: 'success',
          text: t('invitation.sentToast', { email }),
        });
      } else if (invitation.emailFailed) {
        setToast({ tone: 'error', text: t('invitation.failedToast') });
      }
      formElement.reset();
      onInvited();
    } catch (err) {
      const message = errorText(errorCode(err));
      setError(message);
      setToast({ tone: 'error', text: message });
    } finally {
      setSubmitting(false);
    }
  };

  const copyLink = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  return (
    <Panel title={t('invitation.title')}>
      <Form onSubmit={onSubmit}>
        <TextField
          label={t('invitation.email')}
          name="email"
          type="email"
          autoComplete="off"
          required
        />
        <SelectField
          label={t('invitation.role')}
          name="role"
          value={role}
          onChange={(event) => setRole(event.target.value as Role)}
        >
          {roles.map((option) => (
            <option key={option} value={option}>
              {t(`role.${option}`)}
            </option>
          ))}
        </SelectField>
        {needsTenant && (
          <SelectField
            label={t('invitation.tenant')}
            name="tenantId"
            defaultValue=""
            required
          >
            <option value="" disabled>
              {t('invitation.tenantPlaceholder')}
            </option>
            {tenants.map((tenant) => (
              <option key={tenant.id} value={tenant.id}>
                {tenant.name}
              </option>
            ))}
          </SelectField>
        )}
        <Button type="submit" variant="submit" disabled={submitting}>
          {submitting ? t('invitation.submitting') : t('invitation.submit')}
        </Button>
      </Form>
      {error && <Notice tone="error">{error}</Notice>}
      {result?.emailed && <Notice>{t('invitation.emailed')}</Notice>}
      {result && !result.emailed && result.acceptUrl && (
        <div className="mt-3">
          <Notice tone={result.emailFailed ? 'error' : 'info'}>
            {result.emailFailed
              ? t('invitation.emailFailed')
              : t('invitation.notEmailed')}
          </Notice>
          <p className="mt-2 break-all bg-blush p-2 font-mono text-[12px]">
            {result.acceptUrl}
          </p>
          <Button
            variant="primary"
            className="mt-2 min-h-[48px] w-full sm:w-auto"
            onClick={() => copyLink(result.acceptUrl ?? '')}
          >
            {copied ? t('invitation.copied') : t('invitation.copy')}
          </Button>
        </div>
      )}
      <Toast toast={toast} onClose={closeToast} />
    </Panel>
  );
}
