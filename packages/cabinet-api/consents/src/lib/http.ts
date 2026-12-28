import { currentUser, handle } from '@org/cabinet-api-auth';
import { HttpError } from '@org/cabinet-api-core';
import {
  asRecord,
  isUuid,
  MAX_RECOMMENDATION_IMAGE_BYTES,
  parseConsentTemplateInput,
  parseCopyEmail,
  parseSignatureImage,
} from '@org/cabinet-models';
import express, { Router, type RequestHandler, type Response } from 'express';
import type { SignatureOwner, SignaturesService } from './signatures.service';
import type { TemplatesService } from './templates.service';
import type { ConsentActor, DocumentsService } from './documents.service';
import type { ConsentCopyService } from './copy.service';
import type { ConsentPdfService } from './pdf.service';
import type { RecommendationsService } from './recommendations.service';

function actorOf(res: Response): ConsentActor {
  const user = currentUser(res);
  return { tenantId: user.tenantId, userId: user.id, role: user.role };
}

function uuidParam(value: string): string {
  if (!isUuid(value)) throw new HttpError(404, 'not_found', 'Not found');
  return value;
}

function found<T>(row: T | null): T {
  if (!row) throw new HttpError(404, 'not_found', 'Not found');
  return row;
}

function ownerOf(res: Response): SignatureOwner {
  const user = currentUser(res);
  return { tenantId: user.tenantId, userId: user.id };
}

/**
 * Routes, mounted under /api, for the logged-in user's own signature:
 *   GET /settings/signature → { image, updatedAt },
 *   PUT /settings/signature { image: PNG data URL },
 *   DELETE /settings/signature;
 * and for the practice's consent forms:
 *   GET /consent-templates (latest version of each),
 *   GET /consent-templates/:id (with its body),
 *   POST /consent-templates (import: { key, name, body }; same key = new version),
 *   PUT /consent-templates/:id/active { active },
 *   GET /consent-templates/:id/recommendations ({ layout, image } of the
 *   form's recommendations sheet),
 *   GET/PUT/DELETE /consent-templates/:id/recommendations/image (the
 *   sheet's picture; PUT sends the JPEG or PNG file itself);
 * and for the forms filled for patients:
 *   GET/POST /patients/:id/consents ({ templateId } starts one),
 *   GET /patients/:id/image-consent (may images be published: the answer
 *   of the newest signed form that asks, or null),
 *   GET/DELETE /consents/:id (delete: only an unsigned draft),
 *   PUT /consents/:id/answers { stage, answers },
 *   POST /consents/:id/signatures { blockId, image } (the patient, one
 *   place at a time), POST /consents/:id/doctor-signature (owner only: her
 *   saved signature on every doctor place of the open stage, which closes it),
 *   GET /consents/:id/pdf[?part=post|recommendations] (the consent once
 *   signed, the post sheet and the recommendations sheet once signed too;
 *   the file name holds no name),
 *   PUT /consents/:id/copy { email | null } (the patient's copy, confirmed
 *   on the tablet), POST /consents/:id/copy/send (again, after a failure).
 *   The copy also goes out by itself when the doctor signs the post sheet.
 */
export function createConsentsRouter(
  signatures: SignaturesService,
  templates: TemplatesService,
  documents: DocumentsService,
  pdfs: ConsentPdfService,
  copies: ConsentCopyService,
  recommendations: RecommendationsService,
  requireUser: RequestHandler,
): Router {
  const router = Router();
  router.use(
    [
      '/settings/signature',
      '/consent-templates',
      '/consents',
      '/patients/:id/consents',
      '/patients/:id/image-consent',
    ],
    requireUser,
  );

  router.get(
    '/settings/signature',
    handle(async (req, res) => {
      res.json({ data: await signatures.get(ownerOf(res)) });
    }),
  );
  router.put(
    '/settings/signature',
    handle(async (req, res) => {
      const parsed = parseSignatureImage(req.body);
      if (!parsed.ok) throw new HttpError(400, parsed.code, 'Invalid input');
      res.json({ data: await signatures.set(ownerOf(res), parsed.value) });
    }),
  );
  router.delete(
    '/settings/signature',
    handle(async (req, res) => {
      await signatures.remove(ownerOf(res));
      res.status(204).end();
    }),
  );

  router.get(
    '/consent-templates',
    handle(async (req, res) => {
      res.json({ data: await templates.list(ownerOf(res).tenantId) });
    }),
  );
  router.get(
    '/consent-templates/:id',
    handle(async (req, res) => {
      const id = uuidParam(req.params['id']);
      res.json({ data: found(await templates.get(ownerOf(res).tenantId, id)) });
    }),
  );
  router.post(
    '/consent-templates',
    handle(async (req, res) => {
      const parsed = parseConsentTemplateInput(req.body);
      if (!parsed.ok) throw new HttpError(400, parsed.code, 'Invalid input');
      res.json({ data: await templates.import(ownerOf(res), parsed.value) });
    }),
  );
  router.put(
    '/consent-templates/:id/active',
    handle(async (req, res) => {
      const id = uuidParam(req.params['id']);
      const active = (req.body as { active?: unknown } | undefined)?.active;
      if (typeof active !== 'boolean')
        throw new HttpError(400, 'invalid_active', 'Invalid input');
      res.json({
        data: found(await templates.setActive(ownerOf(res), id, active)),
      });
    }),
  );

  router.get(
    '/consent-templates/:id/recommendations',
    handle(async (req, res) => {
      const id = uuidParam(req.params['id']);
      const tenantId = ownerOf(res).tenantId;
      const template = found(await templates.get(tenantId, id));
      const image = await recommendations.image(tenantId, id);
      res.json({
        data: {
          layout: !!template.body.recommendations,
          image: image && {
            contentType: image.contentType,
            sizeBytes: image.sizeBytes,
            updatedAt: image.updatedAt,
          },
        },
      });
    }),
  );
  router.get(
    '/consent-templates/:id/recommendations/image',
    handle(async (req, res) => {
      const id = uuidParam(req.params['id']);
      const image = found(
        await recommendations.image(ownerOf(res).tenantId, id),
      );
      res.type(image.contentType).send(Buffer.from(image.data));
    }),
  );
  router.put(
    '/consent-templates/:id/recommendations/image',
    // The file itself: JSON bodies stay small, a designed page is not.
    express.raw({
      type: () => true,
      limit: MAX_RECOMMENDATION_IMAGE_BYTES,
    }),
    handle(async (req, res) => {
      const id = uuidParam(req.params['id']);
      const data: unknown = req.body;
      res.json({
        data: found(
          await recommendations.setImage(
            ownerOf(res),
            id,
            req.headers['content-type'],
            Buffer.isBuffer(data) ? data : new Uint8Array(),
          ),
        ),
      });
    }),
  );
  router.delete(
    '/consent-templates/:id/recommendations/image',
    handle(async (req, res) => {
      const id = uuidParam(req.params['id']);
      if (!(await recommendations.removeImage(ownerOf(res), id)))
        throw new HttpError(404, 'not_found', 'Not found');
      res.status(204).end();
    }),
  );

  router.get(
    '/patients/:id/consents',
    handle(async (req, res) => {
      const id = uuidParam(req.params['id']);
      res.json({ data: found(await documents.list(actorOf(res), id)) });
    }),
  );
  router.get(
    '/patients/:id/image-consent',
    handle(async (req, res) => {
      const id = uuidParam(req.params['id']);
      const consent = await documents.imageConsent(actorOf(res), id);
      if (consent === undefined)
        throw new HttpError(404, 'not_found', 'Not found');
      res.json({ data: consent });
    }),
  );
  router.post(
    '/patients/:id/consents',
    handle(async (req, res) => {
      const id = uuidParam(req.params['id']);
      const templateId = asRecord(req.body)['templateId'];
      if (!isUuid(templateId))
        throw new HttpError(404, 'template_not_found', 'Not found');
      res.status(201).json({
        data: found(await documents.create(actorOf(res), id, templateId)),
      });
    }),
  );
  router.get(
    '/consents/:id',
    handle(async (req, res) => {
      const id = uuidParam(req.params['id']);
      res.json({ data: found(await documents.get(actorOf(res), id)) });
    }),
  );
  router.delete(
    '/consents/:id',
    handle(async (req, res) => {
      const id = uuidParam(req.params['id']);
      if (!(await documents.discard(actorOf(res), id)))
        throw new HttpError(404, 'not_found', 'Not found');
      res.status(204).end();
    }),
  );
  router.get(
    '/consents/:id/pdf',
    handle(async (req, res) => {
      const id = uuidParam(req.params['id']);
      const asked = req.query['part'];
      const part =
        asked === 'post' || asked === 'recommendations' ? asked : 'consent';
      const pdf = found(
        part === 'recommendations'
          ? await recommendations.render(actorOf(res), id)
          : await pdfs.render(actorOf(res), id, part),
      );
      const name = {
        consent: 'consimtamant',
        post: 'fisa-post-procedura',
        recommendations: 'recomandari',
      }[part];
      res
        .type('application/pdf')
        .set('Content-Disposition', `inline; filename="${name}-${id}.pdf"`)
        .set('Cache-Control', 'no-store')
        // Shown inside the app's own page (with Închide), never elsewhere.
        .set('X-Frame-Options', 'SAMEORIGIN')
        .set('Content-Security-Policy', "frame-ancestors 'self'")
        .send(Buffer.from(pdf));
    }),
  );
  router.put(
    '/consents/:id/answers',
    handle(async (req, res) => {
      const id = uuidParam(req.params['id']);
      const body = asRecord(req.body);
      const stage = body['stage'];
      if (stage !== 'before' && stage !== 'after')
        throw new HttpError(400, 'invalid_stage', 'Invalid input');
      res.json({
        data: found(
          await documents.saveAnswers(actorOf(res), id, stage, body['answers']),
        ),
      });
    }),
  );
  router.post(
    '/consents/:id/signatures',
    handle(async (req, res) => {
      const id = uuidParam(req.params['id']);
      const body = asRecord(req.body);
      const blockId = body['blockId'];
      if (typeof blockId !== 'string')
        throw new HttpError(400, 'invalid_signature_block', 'Invalid input');
      let image: string | null = null;
      if (body['image'] !== undefined) {
        const parsed = parseSignatureImage(body);
        if (!parsed.ok) throw new HttpError(400, parsed.code, 'Invalid input');
        image = parsed.value;
      }
      res.status(201).json({
        data: found(await documents.sign(actorOf(res), id, blockId, image)),
      });
    }),
  );
  router.post(
    '/consents/:id/doctor-signature',
    handle(async (req, res) => {
      const id = uuidParam(req.params['id']);
      const actor = actorOf(res);
      const signed = found(await documents.signAsDoctor(actor, id));
      res.status(201).json({ data: await copies.sendIfReady(actor, signed) });
    }),
  );
  router.put(
    '/consents/:id/copy',
    handle(async (req, res) => {
      const id = uuidParam(req.params['id']);
      const parsed = parseCopyEmail(req.body);
      if (!parsed.ok) throw new HttpError(400, parsed.code, 'Invalid input');
      res.json({
        data: found(
          await documents.setCopyEmail(actorOf(res), id, parsed.value),
        ),
      });
    }),
  );
  router.post(
    '/consents/:id/copy/send',
    handle(async (req, res) => {
      const id = uuidParam(req.params['id']);
      res.json({ data: found(await copies.send(actorOf(res), id)) });
    }),
  );

  return router;
}
