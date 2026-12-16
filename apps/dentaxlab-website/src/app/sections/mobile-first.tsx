import { mobile } from '../../content/site-content';
import { Icon } from '../components/icon';

export function MobileFirst() {
  return (
    <section id={mobile.id} className="band border-y border-edge bg-graphite">
      <div className="content grid items-center gap-[clamp(28px,5vw,80px)] md:grid-cols-[0.9fr_1.1fr]">
        <div
          role="img"
          aria-label={mobile.menuLabel}
          className="order-2 mx-auto flex w-full max-w-90 flex-col items-end gap-3 rounded-[28px] border border-edge bg-carbon p-7.5 md:order-none"
        >
          {mobile.menu.map((item) => (
            <span
              key={item.label}
              className="flex items-center gap-3 rounded-full bg-ink px-5.5 py-3.5 text-[17px] font-semibold text-carbon shadow-lg"
            >
              <Icon name={item.icon} className="size-5.5 text-teal-deep" />
              {item.label}
            </span>
          ))}
          <span className="mt-1.5 grid size-16 rotate-45 place-items-center rounded-full bg-teal text-on-teal">
            <Icon name="plus" className="size-8" />
          </span>
        </div>
        <div>
          <h2 className="section-title">{mobile.title}</h2>
          <p className="mt-3.5 text-lg text-muted">{mobile.lead}</p>
          <dl className="mt-7">
            {mobile.points.map((point) => (
              <div
                key={point.title}
                className="grid gap-0.5 border-t border-edge py-4 sm:grid-cols-[150px_minmax(0,1fr)] sm:gap-4"
              >
                <dt className="font-semibold text-teal">{point.title}</dt>
                <dd className="m-0 text-muted">{point.text}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </section>
  );
}
