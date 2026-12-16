import { roles } from '../../content/site-content';

export function Roles() {
  return (
    <section id={roles.id} className="band">
      <div className="content">
        <h2 className="section-title">{roles.title}</h2>
        <div className="mt-10 grid gap-5 md:grid-cols-2">
          {roles.items.map((role) => (
            <article
              key={role.title}
              className={`rounded-[20px] border border-edge p-[clamp(22px,3vw,36px)] ${role.highlighted ? 'role-highlight' : 'bg-graphite'}`}
            >
              <h3 className="text-2xl font-semibold">{role.title}</h3>
              <p className="mt-1.5 text-sm text-muted">{role.subtitle}</p>
              <ul className="mt-4.5 list-none p-0">
                {role.can.map((item) => (
                  <li
                    key={item}
                    className="flex gap-3 border-t border-ink/10 py-2.5"
                  >
                    <span className="mt-1 text-teal" aria-hidden="true">
                      ✓
                    </span>
                    {item}
                  </li>
                ))}
                {role.cannot.map((item) => (
                  <li
                    key={item}
                    className="flex gap-3 border-t border-ink/10 py-2.5 text-muted"
                  >
                    <span className="mt-1" aria-hidden="true">
                      –
                    </span>
                    {item}
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </div>
        <p className="mt-4.5 text-sm text-muted">{roles.note}</p>
      </div>
    </section>
  );
}
