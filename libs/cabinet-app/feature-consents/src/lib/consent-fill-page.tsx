import {
  ApiError,
  catalogApi,
  consentsApi,
  patientsApi,
  useSession,
} from '@org/cabinet-app-data-access';
import { errorMessage, formatTime, t } from '@org/cabinet-app-util-i18n';
import { SignaturePad } from '@org/cabinet-app-ui-signature';
import {
  answerableBlocks,
  missingAnswers,
  signatureBlocks,
  type ConsentActor,
  type ConsentAnswers,
  type ConsentDocument,
  type ConsentSection,
  type ConsentStage,
  type PracticeProfile,
} from '@org/cabinet-models';
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AnswerBlock, ProviderBlock, visibleTo } from './consent-blocks';
import { CopyPanel, CopyRequest } from './consent-copy';

const primary =
  'inline-flex min-h-[52px] items-center justify-center rounded-full bg-wine px-6 font-semibold text-ivory disabled:opacity-60';
const secondary =
  'inline-flex min-h-[52px] items-center justify-center rounded-full border border-line bg-white px-6 text-ink';

function codeOf(err: unknown): string {
  return err instanceof ApiError ? err.code : 'generic';
}

/** The part of the form still open: the consent, then the post sheet. */
export function openStage(document: ConsentDocument): ConsentStage | null {
  if (document.status === 'draft') return 'before';
  if (document.status === 'signed') return 'after';
  return null;
}

/** A section belongs to the post sheet when it has blocks filled after. */
export function sectionStage(section: ConsentSection): ConsentStage {
  return section.blocks.some((b) => 'stage' in b && b.stage === 'after')
    ? 'after'
    : 'before';
}

type Load =
  | { status: 'loading' }
  | { status: 'error'; code: string }
  | {
      status: 'ready';
      document: ConsentDocument;
      practice: PracticeProfile;
      /** The address on the patient's record, offered for the copy. */
      email: string | null;
    };

/**
 * A consent form on the clinic tablet (route /consents/:id, full screen).
 * The doctor fills her part, hands the tablet over, the patient answers
 * and signs, then the doctor confirms and applies her saved signature.
 */
export function ConsentFillPage() {
  const { id = '' } = useParams();
  const [load, setLoad] = useState<Load>({ status: 'loading' });

  useEffect(() => {
    let live = true;
    Promise.all([consentsApi.document(id), catalogApi.practice()])
      .then(async ([document, practice]) => {
        const email = await patientsApi
          .get(document.patientId)
          .then((patient) => patient.email)
          .catch(() => null);
        if (live) setLoad({ status: 'ready', document, practice, email });
      })
      .catch(
        (err: unknown) =>
          live && setLoad({ status: 'error', code: codeOf(err) }),
      );
    return () => {
      live = false;
    };
  }, [id]);

  return (
    <div className="min-h-dvh bg-blush text-ink">
      <main className="mx-auto max-w-3xl px-4 py-6">
        {load.status === 'loading' && (
          <p className="text-muted">{t('consents.loading')}</p>
        )}
        {load.status === 'error' && (
          <>
            <Link to="/patients" className="text-wine underline">
              {t('patients.back')}
            </Link>
            <p role="alert" className="mt-3 text-wine">
              {errorMessage(load.code)}
            </p>
          </>
        )}
        {load.status === 'ready' && (
          <ConsentForm
            initial={load.document}
            practice={load.practice}
            email={load.email}
          />
        )}
      </main>
    </div>
  );
}

function ConsentForm({
  initial,
  practice,
  email,
}: {
  initial: ConsentDocument;
  practice: PracticeProfile;
  email: string | null;
}) {
  const navigate = useNavigate();
  const { state: session } = useSession();
  const isOwner =
    session.status === 'authenticated' && session.user.role === 'owner';
  const [document, setDocument] = useState(initial);
  const [answers, setAnswers] = useState<ConsentAnswers>(initial.answers);
  const [holder, setHolder] = useState<ConsentActor>('doctor');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const saves = useRef<Promise<unknown>>(Promise.resolve());

  const stage = openStage(document);
  const back = `/patients/${document.patientId}`;

  if (!stage) return <Finished document={document} back={back} email={email} />;

  const sigs = signatureBlocks(document.body).filter((b) => b.stage === stage);
  const signedAt = (blockId: string) =>
    document.signatures.find((s) => s.blockId === blockId)?.signedAt ?? null;
  const hasSigned = (by: ConsentActor) =>
    sigs.some((b) => b.by === by && signedAt(b.id));
  const patientDone = sigs
    .filter((b) => b.by === 'patient')
    .every((b) => signedAt(b.id));
  const labels = new Map(
    answerableBlocks(document.body).map((b) => [b.id, b.label]),
  );
  const missing = missingAnswers(document.body, answers, stage, holder).map(
    (blockId) => labels.get(blockId) ?? blockId,
  );

  function change(blockId: string, value: string | string[]) {
    setAnswers((current) => ({ ...current, [blockId]: value }));
  }

  /** Saves in order; signing waits for every save before it. */
  function commit(blockId: string, value: string | string[]) {
    if (!stage) return;
    const open = stage;
    saves.current = saves.current
      .then(() =>
        consentsApi.saveAnswers(document.id, open, { [blockId]: value }),
      )
      .then(setDocument)
      .catch((err: unknown) => setError(codeOf(err)));
  }

  async function signAll(by: ConsentActor, images: Record<string, string>) {
    setBusy(true);
    setError(null);
    try {
      await saves.current;
      let latest = document;
      if (by === 'doctor') latest = await consentsApi.signAsDoctor(document.id);
      else
        for (const block of sigs)
          if (block.by === 'patient' && !signedAt(block.id))
            latest = await consentsApi.sign(
              document.id,
              block.id,
              images[block.id],
            );
      setDocument(latest);
      if (openStage(latest) !== stage) {
        setAnswers(latest.answers);
        setHolder('doctor');
      }
    } catch (err) {
      setError(codeOf(err));
    } finally {
      setBusy(false);
    }
  }

  async function discard() {
    setBusy(true);
    try {
      await consentsApi.discard(document.id);
      navigate(back);
    } catch (err) {
      setError(codeOf(err));
      setBusy(false);
    }
  }

  const sections = document.body.sections.filter(
    (s) => sectionStage(s) === stage,
  );
  return (
    <div>
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          {holder === 'doctor' && (
            <Link
              to={back}
              className="inline-flex min-h-[44px] items-center text-wine underline"
            >
              {t('consents.back')}
            </Link>
          )}
          <h1 className="font-serif text-[28px] text-wine">
            {document.templateName}
          </h1>
          <p className="text-muted">
            {t('consents.version', { version: document.version })}
            {stage === 'after' && ` · ${t('consents.stage.after')}`}
            {' · '}
            {t(
              holder === 'doctor'
                ? 'consents.mode.doctor'
                : 'consents.mode.patient',
            )}
          </p>
        </div>
        <button
          type="button"
          className={secondary}
          onClick={() => {
            setHolder(holder === 'doctor' ? 'patient' : 'doctor');
            window.scrollTo?.({ top: 0 });
          }}
        >
          {t(holder === 'doctor' ? 'consents.toPatient' : 'consents.toDoctor')}
        </button>
      </header>

      {document.status === 'signed' && (
        <a
          href={consentsApi.pdfUrl(document.id)}
          target="_blank"
          rel="noreferrer"
          className="mt-2 inline-flex min-h-[44px] items-center text-wine underline"
        >
          {t('consents.openPdf')}
        </a>
      )}

      {sections.map((section) => (
        <section
          key={section.id}
          aria-labelledby={`s-${section.id}`}
          className="mt-6 space-y-4 rounded-2xl border border-line bg-ivory p-4"
        >
          <div>
            <h2
              id={`s-${section.id}`}
              className="font-serif text-[24px] text-wine"
            >
              {section.title}
            </h2>
            {section.intro && <p className="text-muted">{section.intro}</p>}
          </div>
          {section.blocks.map((block) => {
            if (block.type === 'text')
              return (
                <div key={block.id}>
                  {block.title && (
                    <h3 className="font-semibold text-ink">{block.title}</h3>
                  )}
                  <p className="whitespace-pre-line text-ink">{block.text}</p>
                </div>
              );
            if (block.type === 'provider')
              return <ProviderBlock key={block.id} practice={practice} />;
            if (block.type === 'signature') return null;
            const value = answers[block.id];
            if (!visibleTo(block, holder, value)) return null;
            return (
              <AnswerBlock
                key={block.id}
                block={block}
                value={value}
                editable={
                  block.by === holder &&
                  block.stage === stage &&
                  !hasSigned(block.by)
                }
                onChange={(next) => change(block.id, next)}
                onCommit={(next) => commit(block.id, next)}
              />
            );
          })}
        </section>
      ))}

      <section
        aria-labelledby="signatures-title"
        className="mt-6 space-y-4 rounded-2xl border border-line bg-white p-4"
      >
        <h2 id="signatures-title" className="font-serif text-[24px] text-wine">
          {t('consents.signatures')}
        </h2>
        {missing.length > 0 && (
          <p role="note" className="text-wine">
            {missing.length > 3
              ? t('consents.missingCount', { count: missing.length })
              : t('consents.missing', { fields: missing.join(', ') })}
          </p>
        )}
        {holder === 'patient' && (
          <CopyRequest
            document={document}
            suggested={email}
            onSaved={setDocument}
          />
        )}
        {holder === 'patient' ? (
          <PatientSignatures
            blocks={sigs.filter((b) => b.by === 'patient')}
            signedAt={signedAt}
            ready={missing.length === 0 && !busy}
            onSign={(images) => signAll('patient', images)}
          />
        ) : (
          <DoctorSignatures
            blocks={sigs.filter((b) => b.by === 'doctor')}
            signedAt={signedAt}
            isOwner={isOwner}
            patientDone={patientDone}
            ready={missing.length === 0 && !busy}
            onSign={() => signAll('doctor', {})}
          />
        )}
        {error && (
          <p role="alert" className="text-wine">
            {errorMessage(error)}
          </p>
        )}
      </section>

      {holder === 'doctor' &&
        document.status === 'draft' &&
        document.signatures.length === 0 && (
          <Discard busy={busy} onDiscard={discard} />
        )}
    </div>
  );
}

type SignatureBlock = ReturnType<typeof signatureBlocks>[number];

function SignedLine({ label, at }: { label: string; at: string }) {
  return (
    <p className="text-ink">
      <span className="font-medium">{label}</span>:{' '}
      {t('consents.signedAt', { time: formatTime(at) })}
    </p>
  );
}

function PatientSignatures({
  blocks,
  signedAt,
  ready,
  onSign,
}: {
  blocks: SignatureBlock[];
  signedAt: (blockId: string) => string | null;
  ready: boolean;
  onSign: (images: Record<string, string>) => void;
}) {
  const [images, setImages] = useState<Record<string, string | null>>({});
  const open = blocks.filter((b) => !signedAt(b.id));
  if (open.length === 0)
    return (
      <div className="space-y-2">
        {blocks.map((b) => (
          <SignedLine key={b.id} label={b.label} at={signedAt(b.id) ?? ''} />
        ))}
        <p role="status" className="font-medium text-ink">
          {t('consents.patientDone')}
        </p>
      </div>
    );
  const drawn = open.every((b) => images[b.id]);
  return (
    <div className="space-y-4">
      {open.map((b) => (
        <div key={b.id}>
          <p className="font-medium text-ink">{b.label}</p>
          <SignaturePad
            label={t('consents.padFor', { label: b.label })}
            clearLabel={t('consents.clear')}
            onChange={(image) =>
              setImages((current) => ({ ...current, [b.id]: image }))
            }
          />
        </div>
      ))}
      <button
        type="button"
        className={primary}
        disabled={!ready || !drawn}
        onClick={() => {
          const done: Record<string, string> = {};
          for (const b of open) done[b.id] = images[b.id] ?? '';
          onSign(done);
        }}
      >
        {t('consents.patientSign')}
      </button>
    </div>
  );
}

function DoctorSignatures({
  blocks,
  signedAt,
  isOwner,
  patientDone,
  ready,
  onSign,
}: {
  blocks: SignatureBlock[];
  signedAt: (blockId: string) => string | null;
  isOwner: boolean;
  patientDone: boolean;
  ready: boolean;
  onSign: () => void;
}) {
  const [confirmed, setConfirmed] = useState(false);
  const signed = blocks.filter((b) => signedAt(b.id));
  const open = blocks.length - signed.length;
  return (
    <div className="space-y-3">
      {signed.map((b) => (
        <SignedLine key={b.id} label={b.label} at={signedAt(b.id) ?? ''} />
      ))}
      {open > 0 && !patientDone && (
        <p className="text-muted">{t('consents.waitPatient')}</p>
      )}
      {open > 0 && patientDone && !isOwner && (
        <p className="text-muted">{t('consents.ownerOnly')}</p>
      )}
      {open > 0 && patientDone && isOwner && (
        <>
          <label className="flex items-start gap-3 text-ink">
            <input
              type="checkbox"
              className="mt-1 size-6 accent-wine"
              checked={confirmed}
              onChange={(e) => setConfirmed(e.target.checked)}
            />
            {t('consents.confirm')}
          </label>
          <button
            type="button"
            className={primary}
            disabled={!confirmed || !ready}
            onClick={onSign}
          >
            {t('consents.doctorSign')}
          </button>
        </>
      )}
    </div>
  );
}

function Discard({
  busy,
  onDiscard,
}: {
  busy: boolean;
  onDiscard: () => void;
}) {
  const [asking, setAsking] = useState(false);
  if (!asking)
    return (
      <button
        type="button"
        className="mt-6 min-h-[44px] text-wine underline"
        onClick={() => setAsking(true)}
      >
        {t('consents.discard')}
      </button>
    );
  return (
    <div className="mt-6 flex flex-wrap items-center gap-3">
      <p className="text-ink">{t('consents.discardConfirm')}</p>
      <button
        type="button"
        className={primary}
        disabled={busy}
        onClick={onDiscard}
      >
        {t('consents.discardYes')}
      </button>
      <button
        type="button"
        className={secondary}
        onClick={() => setAsking(false)}
      >
        {t('consents.keep')}
      </button>
    </div>
  );
}

function Finished({
  document,
  back,
  email,
}: {
  document: ConsentDocument;
  back: string;
  email: string | null;
}) {
  return (
    <div>
      <Link
        to={back}
        className="inline-flex min-h-[44px] items-center text-wine underline"
      >
        {t('consents.back')}
      </Link>
      <h1 className="font-serif text-[28px] text-wine">
        {document.templateName}
      </h1>
      <p role="status" className="mt-3 text-ink">
        {t(
          document.status === 'refused'
            ? 'consents.done.refused'
            : 'consents.done.completed',
        )}
      </p>
      <div className="mt-4 flex flex-wrap gap-3">
        <a
          href={consentsApi.pdfUrl(document.id)}
          target="_blank"
          rel="noreferrer"
          className={primary}
        >
          {t('consents.openPdf')}
        </a>
        {document.status === 'completed' && (
          <a
            href={consentsApi.pdfUrl(document.id, 'post')}
            target="_blank"
            rel="noreferrer"
            className={secondary}
          >
            {t('consents.openPostPdf')}
          </a>
        )}
      </div>
      {/* A refusal means no procedure, so no copy goes out. */}
      {document.status === 'completed' && (
        <CopyPanel document={document} suggested={email} />
      )}
    </div>
  );
}
