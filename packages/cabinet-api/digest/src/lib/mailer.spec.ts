import { createMailer } from './mailer';

const email = {
  to: 'doctor@example.com',
  subject: 'S',
  text: 'T',
  html: '<p>H</p>',
};

describe('mailer', () => {
  it('needs an API key and a sender', () => {
    expect(createMailer({})).toBeNull();
    expect(createMailer({ BREVO_API_KEY: 'k' })).toBeNull();
    expect(
      createMailer({ BREVO_API_KEY: 'k', MAIL_FROM: 'no-reply@example.com' }),
    ).not.toBeNull();
  });

  it('posts to Brevo with the sender name', async () => {
    const fetchFn = vi.fn<typeof fetch>(
      async () => new Response('{}', { status: 201 }),
    );
    const mailer = createMailer(
      {
        BREVO_API_KEY: 'k',
        MAIL_FROM: 'no-reply@example.com',
        MAIL_FROM_NAME: 'Cabinet Test',
      },
      fetchFn,
    );
    await mailer?.send(email);
    const [url, init] = fetchFn.mock.calls[0];
    expect(url).toBe('https://api.brevo.com/v3/smtp/email');
    expect(JSON.parse(String(init?.body))).toEqual({
      sender: { email: 'no-reply@example.com', name: 'Cabinet Test' },
      to: [{ email: 'doctor@example.com' }],
      subject: 'S',
      textContent: 'T',
      htmlContent: '<p>H</p>',
    });
  });

  it('attaches files in base64', async () => {
    const fetchFn = vi.fn<typeof fetch>(
      async () => new Response('{}', { status: 201 }),
    );
    await createMailer(
      { BREVO_API_KEY: 'k', MAIL_FROM: 'no-reply@example.com' },
      fetchFn,
    )?.send({
      ...email,
      attachments: [
        { name: 'a.pdf', content: new TextEncoder().encode('%PDF') },
      ],
    });
    expect(
      JSON.parse(String(fetchFn.mock.calls[0][1]?.body)).attachment,
    ).toEqual([{ name: 'a.pdf', content: 'JVBERg==' }]);
  });

  it('fails with the status only, and defaults the name', async () => {
    const fetchFn = vi.fn<typeof fetch>(
      async () => new Response('x', { status: 401 }),
    );
    const mailer = createMailer(
      { BREVO_API_KEY: 'k', MAIL_FROM: 'a@example.com' },
      fetchFn,
    );
    await expect(mailer?.send(email)).rejects.toThrow('brevo_send_failed_401');
    expect(JSON.parse(String(fetchFn.mock.calls[0][1]?.body)).sender.name).toBe(
      'Cabinet',
    );
  });
});
