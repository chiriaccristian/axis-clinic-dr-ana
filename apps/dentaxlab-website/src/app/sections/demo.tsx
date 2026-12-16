import { demo, site } from '../../content/site-content';

/** Call to action. Contact lines appear only once they are set in site-content.ts. */
export function Demo() {
  const { phone, email } = site.contact;
  return (
    <section id={demo.id} className="band bg-teal text-on-teal">
      <div className="content grid items-end gap-8 md:grid-cols-[1.3fr_0.7fr]">
        <div>
          <h2 className="section-title">{demo.title}</h2>
          <p className="mt-3.5 max-w-[36em] text-lg text-on-teal-muted">
            {demo.text}
          </p>
          {(phone || email) && (
            <dl className="mt-5 flex flex-wrap gap-x-8 gap-y-2 text-lg">
              {phone && (
                <div>
                  <dt className="text-sm text-on-teal-muted">
                    {demo.phoneLabel}
                  </dt>
                  <dd className="m-0 font-semibold">
                    <a href={`tel:${phone.replace(/\s/g, '')}`}>{phone}</a>
                  </dd>
                </div>
              )}
              {email && (
                <div>
                  <dt className="text-sm text-on-teal-muted">
                    {demo.emailLabel}
                  </dt>
                  <dd className="m-0 font-semibold">
                    <a href={`mailto:${email}`}>{email}</a>
                  </dd>
                </div>
              )}
            </dl>
          )}
        </div>
        <div className="flex md:justify-end">
          <a href={site.appUrl} className="button bg-carbon text-ink">
            {demo.appCta}
          </a>
        </div>
      </div>
    </section>
  );
}
