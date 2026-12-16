import { gettingStarted } from '../../content/site-content';

export function GettingStarted() {
  return (
    <section className="band">
      <div className="content">
        <h2 className="section-title">{gettingStarted.title}</h2>
        <ol className="mt-10 grid list-none gap-5 p-0 md:grid-cols-3">
          {gettingStarted.steps.map((step) => (
            <li key={step.title} className="border-t-2 border-teal pt-4.5">
              <h3 className="text-[19px] leading-tight font-semibold">
                {step.title}
              </h3>
              <p className="mt-2 text-muted">{step.text}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
