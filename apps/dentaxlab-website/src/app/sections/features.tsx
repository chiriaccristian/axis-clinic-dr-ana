import { features } from '../../content/site-content';
import { Icon } from '../components/icon';

export function Features() {
  return (
    <section id={features.id} className="band border-y border-edge bg-graphite">
      <div className="content">
        <h2 className="section-title">{features.title}</h2>
        <ul className="mt-10 grid list-none border-t border-edge p-0 sm:grid-cols-2 lg:grid-cols-3">
          {features.items.map((item) => (
            <li
              key={item.title}
              className="border-b border-edge py-6.5 sm:px-6 sm:[&:nth-child(2n)]:border-l lg:[&:nth-child(2n)]:border-l-0 lg:[&:not(:nth-child(3n+1))]:border-l"
            >
              <Icon name={item.icon} className="mb-3.5 size-7 text-teal" />
              <h3 className="text-[19px] leading-tight font-semibold">
                {item.title}
              </h3>
              <p className="mt-2 text-[15.5px] text-muted">{item.text}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
