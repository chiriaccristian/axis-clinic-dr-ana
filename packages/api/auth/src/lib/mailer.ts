import type { Role } from '@org/models';

/** What an invitation email needs to say. */
export interface InvitationEmail {
  to: string;
  acceptUrl: string;
  role: Role;
  /** Laboratory the account joins; null for a super admin. */
  labName: string | null;
}

/** Sends account emails. Returns false when no email provider is configured. */
export interface Mailer {
  sendInvitation(invitation: InvitationEmail): Promise<boolean>;
}

/** Used when no provider is configured: nothing is sent. */
export class NoopMailer implements Mailer {
  async sendInvitation(): Promise<boolean> {
    return false;
  }
}

export interface BrevoConfig {
  apiKey: string;
  senderEmail: string;
  senderName: string;
}

const BREVO_URL = 'https://api.brevo.com/v3/smtp/email';

/** Transactional email through Brevo's REST API (EU provider). */
export class BrevoMailer implements Mailer {
  constructor(
    private readonly config: BrevoConfig,
    private readonly fetchFn: typeof fetch = fetch,
  ) {}

  async sendInvitation(invitation: InvitationEmail): Promise<boolean> {
    const message = invitationMessage(invitation);
    const response = await this.fetchFn(BREVO_URL, {
      method: 'POST',
      headers: {
        'api-key': this.config.apiKey,
        'content-type': 'application/json',
        accept: 'application/json',
      },
      body: JSON.stringify({
        sender: {
          email: this.config.senderEmail,
          name: this.config.senderName,
        },
        to: [{ email: invitation.to }],
        subject: message.subject,
        htmlContent: message.html,
        textContent: message.text,
      }),
    });
    if (!response.ok) {
      // Only the status: the body may echo the recipient address.
      throw new Error(`brevo_send_failed_${response.status}`);
    }
    return true;
  }
}

/** Picks Brevo when its settings are present, otherwise sends nothing. */
export function createMailer(env: NodeJS.ProcessEnv): Mailer {
  const apiKey = env['BREVO_API_KEY'];
  const senderEmail = env['MAIL_FROM'];
  if (!apiKey || !senderEmail) return new NoopMailer();
  return new BrevoMailer({
    apiKey,
    senderEmail,
    senderName: env['MAIL_FROM_NAME'] ?? 'CRM',
  });
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const ROLE_LABEL: Record<Role, string> = {
  super_admin: 'super admin',
  manager: 'manager de laborator',
  technician: 'tehnician dentar',
};

const ROLE_SCOPE: Record<Role, string> = {
  super_admin:
    'Vei putea administra laboratoarele și conturile utilizatorilor din CRM.',
  manager:
    'Vei putea gestiona lucrările primite de la medici, catalogul de servicii și prețuri, medicii colaboratori și echipa laboratorului.',
  technician:
    'Vei vedea lucrările la care ești alocat(ă), vei actualiza stadiul lor și vei putea scana eticheta QR a fiecărei lucrări.',
};

/** Subject, plain text and HTML of the invitation email (Romanian). */
export function invitationMessage(invitation: InvitationEmail): {
  subject: string;
  text: string;
  html: string;
} {
  const role = ROLE_LABEL[invitation.role];
  const lab = invitation.labName?.trim() || null;
  const subject = lab
    ? `Invitație în echipa laboratorului ${lab}`
    : 'Invitație în CRM-ul laboratorului dentar';
  const intro = lab
    ? `Ai fost invitat(ă) să te alături echipei laboratorului de tehnică dentară „${lab}” ca ${role}.`
    : `Ai fost invitat(ă) în CRM-ul laboratorului de tehnică dentară ca ${role}.`;
  const scope = ROLE_SCOPE[invitation.role];
  const action =
    'Creează-ți contul alegând un nume de utilizator și o parolă. Linkul este valabil 7 zile și poate fi folosit o singură dată.';
  const ignore =
    'Dacă nu lucrezi cu acest laborator sau nu așteptai invitația, poți ignora emailul.';

  const text = [
    'Bună ziua,',
    '',
    intro,
    scope,
    '',
    action,
    invitation.acceptUrl,
    '',
    ignore,
  ].join('\n');

  const url = escapeHtml(invitation.acceptUrl);
  const html = `<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.5;color:#3D2730;max-width:560px">
<p>Bună ziua,</p>
<p>${escapeHtml(intro)}</p>
<p>${escapeHtml(scope)}</p>
<p>${escapeHtml(action)}</p>
<p style="margin:24px 0"><a href="${url}" style="display:inline-block;background:#62303F;color:#ffffff;text-decoration:none;padding:12px 20px;border-radius:4px">Creează contul</a></p>
<p style="font-size:13px;color:#806A70">Dacă butonul nu funcționează, copiază acest link în browser:<br><a href="${url}" style="color:#62303F;word-break:break-all">${url}</a></p>
<p style="font-size:13px;color:#806A70">${escapeHtml(ignore)}</p>
</div>`;

  return { subject, text, html };
}
