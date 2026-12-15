import {
  BrevoMailer,
  createMailer,
  invitationMessage,
  NoopMailer,
} from './mailer';

const invite = (to: string, acceptUrl: string) => ({
  to,
  acceptUrl,
  role: 'technician' as const,
  labName: 'Laborator Test',
});

describe('mailer', () => {
  it('sends nothing without Brevo settings', async () => {
    const mailer = createMailer({});
    expect(mailer).toBeInstanceOf(NoopMailer);
    expect(
      await mailer.sendInvitation(invite('a@example.com', 'https://x')),
    ).toBe(false);
  });

  it('posts the invitation to Brevo with the API key header', async () => {
    const calls: Array<{ url: string; init: RequestInit }> = [];
    const fakeFetch = async (
      url: string | URL | Request,
      init?: RequestInit,
    ) => {
      calls.push({ url: String(url), init: init ?? {} });
      return new Response('{}', { status: 201 });
    };
    const mailer = new BrevoMailer(
      {
        apiKey: 'test-key',
        senderEmail: 'no-reply@drana.ro',
        senderName: 'DentaXLab',
      },
      fakeFetch as typeof fetch,
    );
    expect(
      await mailer.sendInvitation(
        invite('dr@example.com', 'https://crm/accept#token=t'),
      ),
    ).toBe(true);
    expect(calls[0].url).toBe('https://api.brevo.com/v3/smtp/email');
    expect((calls[0].init.headers as Record<string, string>)['api-key']).toBe(
      'test-key',
    );
    const payload = JSON.parse(String(calls[0].init.body));
    expect(payload.to).toEqual([{ email: 'dr@example.com' }]);
    expect(payload.textContent).toContain('https://crm/accept#token=t');
  });

  it('fails without exposing the response body', async () => {
    const mailer = new BrevoMailer(
      { apiKey: 'k', senderEmail: 'a@b.ro', senderName: 'X' },
      (async () =>
        new Response('dr@example.com rejected', {
          status: 400,
        })) as typeof fetch,
    );
    await expect(
      mailer.sendInvitation(invite('dr@example.com', 'u')),
    ).rejects.toThrow('brevo_send_failed_400');
  });

  it('writes the invitation for a dental laboratory and the invited role', () => {
    const message = invitationMessage(
      invite('t@example.com', 'https://crm/accept#token=t'),
    );
    expect(message.subject).toBe(
      'Invitație în echipa laboratorului Laborator Test',
    );
    expect(message.text).toContain('laboratorului de tehnică dentară');
    expect(message.text).toContain('ca tehnician dentar');
    expect(message.text).toContain('https://crm/accept#token=t');
    expect(message.text).not.toMatch(/pacien|clinic/i);
    expect(message.html).toContain('href="https://crm/accept#token=t"');
  });

  it('escapes the laboratory name in the HTML', () => {
    const message = invitationMessage({
      to: 'm@example.com',
      acceptUrl: 'https://crm/a',
      role: 'manager',
      labName: '<b>Lab</b>',
    });
    expect(message.html).not.toContain('<b>Lab</b>');
    expect(message.html).toContain('&lt;b&gt;Lab&lt;/b&gt;');
    expect(message.text).toContain('ca manager de laborator');
  });

  it('invites a super admin without naming a laboratory', () => {
    const message = invitationMessage({
      to: 's@example.com',
      acceptUrl: 'https://crm/a',
      role: 'super_admin',
      labName: null,
    });
    expect(message.subject).toBe('Invitație în CRM-ul laboratorului dentar');
  });
});
