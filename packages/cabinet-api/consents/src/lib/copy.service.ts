import type { Catalog } from '@org/cabinet-api-catalog';
import { HttpError } from '@org/cabinet-api-core';
import {
  dateKey,
  type ConsentDocument,
  type PracticeProfile,
} from '@org/cabinet-models';
import type { ConsentActor, DocumentsService } from './documents.service';
import type { ConsentPdfService } from './pdf.service';
import type { RecommendationsService } from './recommendations.service';

/** An e-mail with files, as the Brevo mailer sends it. */
export interface CopyEmail {
  to: string;
  subject: string;
  text: string;
  html: string;
  attachments: { name: string; content: Uint8Array }[];
}

export interface CopyMailer {
  send(email: CopyEmail): Promise<void>;
}

function printed(iso: string): string {
  const [y, m, d] = dateKey(new Date(iso)).split('-');
  return `${d}.${m}.${y}`;
}

function escape(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * "Clinica Exemplu by Dr. Maria" → the name big, "by Dr. Maria" under it.
 * Only a brand name is split: a company name ("X BY Y S.R.L.") stays whole.
 */
function brandHeader(brand: string, split: boolean): string {
  const at = split ? brand.search(/\sby\s/i) : -1;
  const [name, by] =
    at > 0 ? [brand.slice(0, at), brand.slice(at + 1)] : [brand, ''];
  return (
    `<div style="font-size:22px;letter-spacing:4px;text-transform:uppercase;color:#4a3b36">${escape(name)}</div>` +
    (by
      ? `<div style="font-size:14px;font-style:italic;color:#8a7a72">${escape(by)}</div>`
      : '')
  );
}

const paragraph = (html: string) => `<p style="margin:0 0 14px">${html}</p>`;

/**
 * The patient's e-mail after a procedure. It holds no medical data: not
 * the procedure, not the form's name. Everything is in the attached PDFs.
 * Brand, contact and sign-off come from the practice profile; each line
 * whose data is missing is left out.
 */
export function copyMessage(
  document: ConsentDocument,
  practice: PracticeProfile,
  firstName: string | null,
  withRecommendations = false,
): Omit<CopyEmail, 'to' | 'attachments'> & {
  files: { consent: string; post: string; recommendations: string };
} {
  const day = printed(
    document.completedAt ?? document.signedAt ?? document.createdAt,
  );
  const brand = practice.brandName ?? practice.legalName;
  const signOff = practice.signOffName ?? practice.doctorName;
  const greeting = firstName ? `Bună ziua, ${firstName},` : 'Bună ziua,';
  const thanks = 'Vă mulțumim pentru încrederea acordată!';
  const intro = `În urma vizitei dumneavoastră din ${day}, vă transmitem în atașament următoarele documente:`;
  const files = [
    'Formularele de consimțământ semnate',
    'Fișa post-procedură și recomandările de îngrijire',
    ...(withRecommendations ? ['Fișa cu recomandări după procedură'] : []),
  ];
  const keep =
    'Vă recomandăm să păstrați aceste documente și să consultați cu atenție recomandările primite.';
  const questions =
    'Dacă aveți întrebări sau nelămuriri, vă stăm cu drag la dispoziție.';
  const contact = [practice.phone, practice.contactEmail].filter(
    (line): line is string => !!line,
  );
  const closing = [
    'Cu drag,',
    ...[signOff, practice.brandName].filter((l): l is string => !!l),
  ];
  const notice =
    'Acest mesaj a fost generat automat și conține informații confidențiale, destinate exclusiv persoanei căreia îi este adresat. Dacă l-ați primit din eroare, vă rugăm să ne anunțați și să îl ștergeți.';

  const text = [
    ...(brand ? [brand] : []),
    `${greeting}\n${thanks}`,
    intro,
    files.map((file) => `* ${file}`).join('\n'),
    `${keep}\n${questions}`,
    ...(contact.length ? [contact.join('\n')] : []),
    closing.join('\n'),
    '---',
    notice,
    ...(practice.legalName ? [practice.legalName] : []),
  ].join('\n\n');

  const lines = (items: string[]) => items.map(escape).join('<br>');
  const html =
    '<div style="font-family:Georgia,\'Times New Roman\',serif;color:#3a302c;font-size:15px;line-height:1.6;max-width:560px;margin:0 auto;padding:24px">' +
    (brand
      ? `<div style="text-align:center;margin-bottom:28px">${brandHeader(brand, !!practice.brandName)}</div>`
      : '') +
    paragraph(`${escape(greeting)}<br>${escape(thanks)}`) +
    paragraph(escape(intro)) +
    `<ul style="margin:0 0 14px;padding-left:22px">${files.map((f) => `<li>${escape(f)}</li>`).join('')}</ul>` +
    paragraph(`${escape(keep)}<br>${escape(questions)}`) +
    (contact.length ? paragraph(lines(contact)) : '') +
    paragraph(lines(closing)) +
    '<hr style="border:0;border-top:1px solid #e4dcd6;margin:24px 0 12px">' +
    `<p style="margin:0 0 6px;font-size:12px;color:#8a7a72">${escape(notice)}</p>` +
    (practice.legalName
      ? `<p style="margin:0;font-size:12px;color:#8a7a72">${escape(practice.legalName)}</p>`
      : '') +
    '</div>';

  return {
    subject: brand
      ? `Documentele vizitei din ${day} · ${brand}`
      : `Documentele vizitei din ${day}`,
    text,
    html,
    files: {
      consent: `consimtamant-${day}.pdf`,
      post: `fisa-post-procedura-${day}.pdf`,
      recommendations: `recomandari-${day}.pdf`,
    },
  };
}

/**
 * Sends the patient the signed PDFs (and the form's recommendations
 * sheet, when it has one) once, when the post-procedure sheet is
 * signed (Cristian, 2026-12-27: a refused form means no procedure and no
 * e-mail), to the address confirmed on the tablet.
 */
export class ConsentCopyService {
  constructor(
    private readonly documents: DocumentsService,
    private readonly pdfs: ConsentPdfService,
    private readonly recommendations: RecommendationsService,
    private readonly catalog: Catalog,
    private readonly mailer: CopyMailer | null,
    private readonly logError: (message: string) => void,
  ) {}

  /** Null when not found; otherwise sends or says why not (HttpError). */
  async send(actor: ConsentActor, id: string): Promise<ConsentDocument | null> {
    const document = await this.documents.get(actor, id);
    if (!document) return null;
    if (document.status !== 'completed')
      throw new HttpError(409, 'consent_not_final', 'Not final');
    if (!document.copyEmail)
      throw new HttpError(409, 'copy_email_missing', 'No address');
    if (!this.mailer)
      throw new HttpError(503, 'mail_not_configured', 'No mailer');
    if (!(await this.documents.claimCopy(actor, id)))
      throw new HttpError(409, 'copy_already_sent', 'Already sent');
    try {
      const consent = await this.pdfs.render(actor, id, 'consent');
      const post = await this.pdfs.render(actor, id, 'post');
      // The form's own designed sheet, when it has one (Cristian, 2026-12-28).
      const sheet = await this.recommendations.render(actor, id);
      const message = copyMessage(
        document,
        await this.catalog.profile(actor.tenantId),
        await this.documents.patientFirstName(actor, document),
        !!sheet,
      );
      await this.mailer.send({
        to: document.copyEmail,
        subject: message.subject,
        text: message.text,
        html: message.html,
        attachments: [
          { name: message.files.consent, content: consent ?? new Uint8Array() },
          { name: message.files.post, content: post ?? new Uint8Array() },
          ...(sheet
            ? [{ name: message.files.recommendations, content: sheet }]
            : []),
        ],
      });
    } catch (err) {
      await this.documents.releaseCopy(actor, id);
      // The id and the error only: the address stays out of the logs.
      this.logError(
        `consent copy ${id}: ${err instanceof Error ? err.message : 'failed'}`,
      );
      throw new HttpError(502, 'copy_send_failed', 'Not sent');
    }
    return this.documents.get(actor, id);
  }

  /** After a signature: sends when everything is in place, never throws. */
  async sendIfReady(actor: ConsentActor, document: ConsentDocument) {
    if (
      document.status !== 'completed' ||
      !document.copyEmail ||
      document.copySentAt ||
      !this.mailer
    )
      return document;
    try {
      return (await this.send(actor, document.id)) ?? document;
    } catch {
      return (await this.documents.get(actor, document.id)) ?? document;
    }
  }
}
