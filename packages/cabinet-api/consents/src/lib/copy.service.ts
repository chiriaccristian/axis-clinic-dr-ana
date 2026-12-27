import type { Catalog } from '@org/cabinet-api-catalog';
import { HttpError } from '@org/cabinet-api-core';
import {
  dateKey,
  type ConsentDocument,
  type PracticeProfile,
} from '@org/cabinet-models';
import type { ConsentActor, DocumentsService } from './documents.service';
import type { ConsentPdfService } from './pdf.service';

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
 * The message holds no medical data: not the procedure, not the form's
 * name. Everything is in the attached PDF.
 */
export function copyMessage(
  document: ConsentDocument,
  practice: PracticeProfile,
): Omit<CopyEmail, 'to' | 'attachments'> & {
  files: { consent: string; post: string };
} {
  const day = printed(
    document.completedAt ?? document.signedAt ?? document.createdAt,
  );
  const sender = practice.legalName ?? practice.doctorName ?? 'Cabinetul';
  const lines = [
    'Bună ziua,',
    `Vă trimitem atașat copiile documentelor semnate la cabinet pe ${day}.`,
    ...(practice.phone
      ? [`Pentru întrebări ne puteți suna la ${practice.phone}.`]
      : []),
    'Mesaj trimis automat.',
    sender,
  ];
  return {
    subject: `Copia documentelor semnate pe ${day}`,
    text: lines.join('\n\n'),
    html: lines.map((line) => `<p>${escape(line)}</p>`).join(''),
    files: {
      consent: `consimtamant-${day}.pdf`,
      post: `fisa-post-procedura-${day}.pdf`,
    },
  };
}

/**
 * Sends the patient the signed PDF once, when the post-procedure sheet is
 * signed (Cristian, 2026-12-27: a refused form means no procedure and no
 * e-mail), to the address confirmed on the tablet.
 */
export class ConsentCopyService {
  constructor(
    private readonly documents: DocumentsService,
    private readonly pdfs: ConsentPdfService,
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
      const message = copyMessage(
        document,
        await this.catalog.profile(actor.tenantId),
      );
      await this.mailer.send({
        to: document.copyEmail,
        subject: message.subject,
        text: message.text,
        html: message.html,
        attachments: [
          { name: message.files.consent, content: consent ?? new Uint8Array() },
          { name: message.files.post, content: post ?? new Uint8Array() },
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
