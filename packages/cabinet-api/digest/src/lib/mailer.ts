/** One e-mail with a plain-text and an HTML body, and maybe files. */
export interface Email {
  to: string;
  subject: string;
  text: string;
  html: string;
  attachments?: { name: string; content: Uint8Array }[];
}

export interface Mailer {
  send(email: Email): Promise<void>;
}

export interface BrevoConfig {
  apiKey: string;
  senderEmail: string;
  senderName: string;
}

const BREVO_URL = 'https://api.brevo.com/v3/smtp/email';

/** Transactional e-mail through Brevo's REST API (EU provider). */
export class BrevoMailer implements Mailer {
  constructor(
    private readonly config: BrevoConfig,
    private readonly fetchFn: typeof fetch = fetch,
  ) {}

  async send(email: Email): Promise<void> {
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
        to: [{ email: email.to }],
        subject: email.subject,
        textContent: email.text,
        htmlContent: email.html,
        ...(email.attachments?.length
          ? {
              attachment: email.attachments.map((file) => ({
                name: file.name,
                content: Buffer.from(file.content).toString('base64'),
              })),
            }
          : {}),
      }),
    });
    // Only the status: the body may echo the recipient address.
    if (!response.ok) throw new Error(`brevo_send_failed_${response.status}`);
  }
}

/** Brevo when BREVO_API_KEY and MAIL_FROM are set, otherwise null. */
export function createMailer(
  env: NodeJS.ProcessEnv,
  fetchFn?: typeof fetch,
): Mailer | null {
  const apiKey = env['BREVO_API_KEY'];
  const senderEmail = env['MAIL_FROM'];
  if (!apiKey || !senderEmail) return null;
  return new BrevoMailer(
    { apiKey, senderEmail, senderName: env['MAIL_FROM_NAME'] ?? 'Cabinet' },
    fetchFn,
  );
}
