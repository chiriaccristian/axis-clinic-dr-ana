import { workFlow } from '../../content/site-content';
import { Icon } from '../components/icon';
import { StatusChip, statusRing } from '../components/status-chip';

/** The five moments of a work, as a horizontal line on desktop, vertical on phones. */
export function WorkFlow() {
  return (
    <section id={workFlow.id} className="band">
      <div className="content">
        <h2 className="section-title">{workFlow.title}</h2>
        <p className="mt-3.5 max-w-[40em] text-lg text-muted">
          {workFlow.lead}
        </p>

        <ol className="relative mt-11 grid list-none gap-6.5 p-0 lg:grid-cols-5 lg:gap-0">
          <span
            className="flow-line absolute top-2.5 bottom-2.5 left-5.75 w-0.5 [--flow-direction:180deg] lg:top-5.75 lg:right-[10%] lg:bottom-auto lg:left-[10%] lg:h-0.5 lg:w-auto lg:[--flow-direction:90deg]"
            aria-hidden="true"
          />
          {workFlow.steps.map((step) => (
            <li
              key={step.title}
              className="relative grid grid-cols-[48px_minmax(0,1fr)] gap-x-4.5 lg:block lg:px-3"
            >
              <span
                className={`row-span-3 grid size-12 place-items-center rounded-full border-2 bg-carbon lg:mb-4.5 ${statusRing[step.tone]}`}
              >
                <Icon name={step.icon} className="size-5.5" />
              </span>
              <h3 className="mb-1.5 text-[19px] leading-tight font-semibold">
                {step.title}
              </h3>
              <p className="text-[15px] text-muted">{step.text}</p>
              {step.statuses.length > 0 && (
                <div className="col-start-2 mt-2.5 flex gap-1.5">
                  {step.statuses.map((status) => (
                    <StatusChip key={status} status={status} />
                  ))}
                </div>
              )}
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
