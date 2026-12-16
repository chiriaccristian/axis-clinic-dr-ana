import { statusLabels, type WorkStatus } from '../../content/site-content';

/** Text + background per status, the same colour rule as the CRM. */
export const statusStyles: Record<WorkStatus, string> = {
  received: 'bg-received-soft text-received-text',
  inProgress: 'bg-in-progress-soft text-in-progress',
  ready: 'bg-ready-soft text-ready',
  delivered: 'bg-delivered-soft text-delivered',
  paid: 'bg-ready-soft text-ready',
};

/** Ring colour of a work-flow step, by status. */
export const statusRing: Record<WorkStatus, string> = {
  received: 'border-received text-received',
  inProgress: 'border-in-progress text-in-progress',
  ready: 'border-ready text-ready',
  delivered: 'border-delivered text-delivered',
  paid: 'border-ready text-ready',
};

interface StatusChipProps {
  status: WorkStatus;
  size?: 'mock' | 'regular';
}

export function StatusChip({ status, size = 'regular' }: StatusChipProps) {
  const sizing =
    size === 'mock' ? 'px-2 py-0.5 text-mock-xs' : 'px-2.5 py-0.5 text-[13px]';
  return (
    <span
      className={`inline-block rounded-full font-medium ${sizing} ${statusStyles[status]}`}
    >
      {statusLabels[status]}
    </span>
  );
}
