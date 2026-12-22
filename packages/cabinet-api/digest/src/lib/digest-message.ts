import { PRACTICE_TIME_ZONE, type PracticeLine } from '@org/cabinet-models';

/** The e-mail's Romanian copy (the API keeps its own, like the CRM mailer). */
const copy = {
  subject: (day: string, count: number) =>
    `Mâine, ${day}: ${count === 1 ? 'o programare' : `${count} programări`}`,
  subjectEmpty: (day: string) => `Mâine, ${day}: nicio programare`,
  intro: (day: string) => `Programul tău de mâine, ${day}:`,
  empty: 'Mâine nu ai programări.',
  blocked: 'Timp rezervat',
  surgery: 'chirurgie',
  aesthetic: 'estetică',
  map: 'Hartă',
  recalls: (count: number) =>
    count === 1
      ? 'De rechemat: un pacient. Vezi lista în aplicație.'
      : `De rechemat: ${count} pacienți. Vezi lista în aplicație.`,
};

const time = new Intl.DateTimeFormat('ro-RO', {
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
  timeZone: PRACTICE_TIME_ZONE,
});

/** One line of the e-mail: never a patient's name or data. */
export interface DigestItem {
  startsAt: Date;
  endsAt: Date;
  procedure: string | null;
  line: PracticeLine | null;
  location: string;
  address: string | null;
  mapsUrl: string | null;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const lineLabel = (line: PracticeLine | null) => (line ? copy[line] : null);

/**
 * Tomorrow's agenda in Romanian: time, procedure and where to go, and how
 * many patients are due for a recall (a count, never who). Sent even when
 * the day is empty, so silence never means a missed e-mail.
 */
export function digestMessage(
  dayTitle: string,
  items: DigestItem[],
  recallsDue = 0,
) {
  const recallText = recallsDue > 0 ? copy.recalls(recallsDue) : null;
  const recallHtml = recallText ? [`<p>${escapeHtml(recallText)}</p>`] : [];
  if (items.length === 0)
    return {
      subject: copy.subjectEmpty(dayTitle),
      text: [copy.empty, ...(recallText ? ['', recallText] : []), ''].join(
        '\n',
      ),
      html: [`<p>${escapeHtml(copy.empty)}</p>`, ...recallHtml].join('\n'),
    };
  const subject = copy.subject(dayTitle, items.length);

  const rows = items.map((item) => {
    const span = `${time.format(item.startsAt)}–${time.format(item.endsAt)}`;
    const what = item.procedure ?? copy.blocked;
    const line = lineLabel(item.line);
    const where = [item.location, item.address].filter(Boolean).join(', ');
    return { span, what, line, where, mapsUrl: item.mapsUrl };
  });

  const text = [
    copy.intro(dayTitle),
    '',
    ...rows.map((row) =>
      [
        `${row.span}  ${row.what}${row.line ? ` (${row.line})` : ''}`,
        `   ${row.where}`,
        ...(row.mapsUrl ? [`   ${row.mapsUrl}`] : []),
      ].join('\n'),
    ),
    ...(recallText ? ['', recallText] : []),
    '',
  ].join('\n');

  const html = [
    `<p>${escapeHtml(copy.intro(dayTitle))}</p>`,
    '<ul style="padding-left:16px">',
    ...rows.map(
      (row) =>
        `<li style="margin-bottom:12px"><strong>${escapeHtml(row.span)}</strong> ${escapeHtml(row.what)}${
          row.line ? ` <em>(${escapeHtml(row.line)})</em>` : ''
        }<br>${escapeHtml(row.where)}${
          row.mapsUrl
            ? ` · <a href="${escapeHtml(row.mapsUrl)}">${copy.map}</a>`
            : ''
        }</li>`,
    ),
    '</ul>',
    ...recallHtml,
  ].join('\n');

  return { subject, text, html };
}
