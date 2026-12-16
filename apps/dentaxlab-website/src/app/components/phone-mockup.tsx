import { phoneMockup } from '../../content/site-content';
import { Icon } from './icon';
import { Logo } from './logo';
import { StatusChip } from './status-chip';

/** A phone showing the CRM's works register in its dark theme (fictional data). */
export function PhoneMockup() {
  const m = phoneMockup;
  return (
    <div
      role="img"
      aria-label={`${m.title}, ${m.month}`}
      className="relative aspect-[9/18.6] w-[min(330px,82vw)] rounded-phone bg-phone-frame p-2.75 shadow-2xl ring-1 ring-edge"
    >
      <div className="relative flex h-full flex-col overflow-hidden rounded-screen bg-carbon text-mock-sm">
        <div className="flex items-center justify-between border-b border-edge bg-graphite px-3.5 pt-5.5 pb-2.5">
          <div>
            <Logo className="text-base" />
            <small className="block text-[10px] text-muted">{m.labName}</small>
          </div>
          <span className="rounded-lg bg-teal px-2.5 py-1.5 text-[10px] font-semibold text-on-teal">
            {m.logout}
          </span>
        </div>

        <div className="flex-1 overflow-hidden px-3 pt-3">
          <p className="text-xl font-bold tracking-tight">{m.title}</p>
          <p className="my-2.5 flex items-center gap-2 text-sm font-bold">
            <span className="grid size-6.5 place-items-center rounded-md border border-edge bg-graphite text-teal">
              ‹
            </span>
            {m.month}
            <span className="grid size-6.5 place-items-center rounded-md border border-edge bg-graphite text-teal">
              ›
            </span>
          </p>

          <div className="grid grid-cols-2 gap-1.5">
            {m.totals.map((t) => (
              <div
                key={t.label}
                className="border border-edge bg-graphite px-2 py-1.75"
              >
                <small className="block text-mock-2xs tracking-wider text-muted uppercase">
                  {t.label}
                </small>
                <b className="text-mock-md">{t.value}</b>
              </div>
            ))}
          </div>

          {m.works.map((w) => (
            <div
              key={w.dates + w.doctor}
              className="mt-1.75 border border-edge bg-graphite px-2.5 py-2.25"
            >
              <div className="flex justify-between text-mock-xs text-muted">
                <span>
                  {w.dates}
                  {w.late && (
                    <span className="text-late"> · {m.lateLabel}</span>
                  )}
                </span>
                <b className="text-mock-md text-ink">{w.amount}</b>
              </div>
              <div className="text-mock-md font-bold">{w.doctor}</div>
              <div className="text-[10px] text-muted">{w.details}</div>
              <div className="mt-1.5 flex items-center gap-1.5 text-mock-xs">
                <StatusChip status={w.status} size="mock" />
                <span className={w.paid ? 'text-ready' : undefined}>
                  {w.paid ? m.paidLabel : m.unpaidLabel}
                </span>
              </div>
            </div>
          ))}
        </div>

        <span className="absolute right-3 bottom-14.5 grid size-11 place-items-center rounded-full bg-teal text-on-teal shadow-lg">
          <Icon name="plus" className="size-6" />
        </span>

        <div className="grid grid-cols-4 border-t border-edge bg-graphite px-1 pt-1.75 pb-4 text-center text-[9px] text-muted">
          {m.tabs.map((tab, index) => (
            <span
              key={tab.label}
              className={index === 0 ? 'text-teal' : undefined}
            >
              <Icon
                name={tab.icon}
                className="mx-auto mb-0.5 block size-4.25"
              />
              {tab.label}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
