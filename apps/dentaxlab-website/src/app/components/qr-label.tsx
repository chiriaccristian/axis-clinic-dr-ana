import { qrLabel } from '../../content/site-content';
import { QR_SIZE, qrIllustrationCells } from './qr-pattern';

const cells = qrIllustrationCells();

/** The printed work label, tilted over the phone in the hero. */
export function QrLabel() {
  return (
    <div
      role="img"
      aria-label={qrLabel.ariaLabel}
      className="absolute bottom-1.5 left-0 flex w-60 -rotate-4 items-center gap-3 rounded-md bg-paper px-3.5 py-3 text-mock-sm leading-snug text-paper-ink shadow-2xl sm:left-[max(0px,calc(50%-300px))] sm:w-68"
    >
      <svg
        viewBox={`0 0 ${QR_SIZE} ${QR_SIZE}`}
        className="size-18 flex-none"
        shapeRendering="crispEdges"
        fill="currentColor"
        aria-hidden="true"
      >
        {cells.map(([x, y]) => (
          <rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" />
        ))}
      </svg>
      <div>
        {qrLabel.lab}
        <b className="block text-mock-md">{qrLabel.doctor}</b>
        {qrLabel.patient}
        <br />
        {qrLabel.items}
        <br />
        {qrLabel.dates}
        <br />
        <code className="font-mono text-[10px] tracking-wider">
          {qrLabel.code}
        </code>
      </div>
    </div>
  );
}
