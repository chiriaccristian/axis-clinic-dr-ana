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
  isShown,
  missingAnswers,
  signatureBlocks,
  type ConsentAnswers,
  type ConsentDocument,
  type ConsentSection,
  type ConsentStage,
  type PracticeProfile,
} from '@org/cabinet-models';
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AnswerBlock, MissingHint, ProviderBlock } from './consent-blocks';
import { CopyPanel, CopyRequest } from './consent-copy';
import { PdfViewer, type PdfPart } from './pdf-viewer';

const primary =
  'inline-flex min-h-[52px] items-center justify-center rounded-full bg-wine px-6 font-semibold text-ivory disabled:opacity-60';
const secondary =
  'inline-flex min-h-[52px] items-center justify-center rounded-full border border-line bg-white px-6 text-ink';

/**
 * Opens a signed PDF over the form, so the form keeps its place and
 * Închide brings the doctor straight back to it.
 */
function PdfButton({
  id,
  part = 'consent',
  className,
  children,
}: {
  id: string;
  part?: PdfPart;
  className: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const onClose = useCallback(() => setOpen(false), []);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={className}>
        {children}
      </button>
      {open && <PdfViewer id={id} part={part} onClose={onClose} />}
    </>
  );
}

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
 * A consent form on the clinic tablet (route /consents/:id, full screen),
 * one form per page with Înapoi / Următorul at the bottom (Cristian,
 * 2026-12-27). The patient signs each page; at the end of each step the
 * doctor confirms once and her saved signature goes on all her places.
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
  const [page, setPage] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // The copy by e-mail is wanted unless the patient unticks it.
  const [copyWanted, setCopyWanted] = useState(true);
  const [copyEmail, setCopyEmail] = useState(initial.copyEmail ?? email ?? '');
  // Between the steps the tablet rests while the procedure is done.
  const [resumed, setResumed] = useState(false);
  const saves = useRef<Promise<unknown>>(Promise.resolve());
  // Set when Următorul (or Semnează) is tapped on a page that is not
  // complete: what is missing is highlighted until it is filled in, the
  // same as Salvează on the patient form (Cristian, 2026-12-28).
  // 'patient' marks the patient's missing answers on the page; 'doctor'
  // (from Aplică semnătura mea) marks every missing answer, hers too.
  const [reveal, setReveal] = useState<'patient' | 'doctor' | null>(null);
  // The place to bring into view once the page shows it (it may be on
  // another page, which renders first).
  const [target, setTarget] = useState<string | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!target) return;
    const place = rootRef.current?.querySelector<HTMLElement>(
      `[data-block="${target}"]`,
    );
    // An answer gets the cursor; a signature has nothing to type in.
    const input = place?.querySelector<HTMLElement>('input, textarea');
    input?.focus({ preventScroll: true });
    // Centred, so the question and its hint stay in view on the tablet.
    place?.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
    setTarget(null);
  }, [target, page]);

  const stage = openStage(document);
  const back = `/patients/${document.patientId}`;

  if (!stage) return <Finished document={document} back={back} email={email} />;
  if (stage === 'after' && !resumed)
    return (
      <Pause
        document={document}
        back={back}
        onResume={() => setResumed(true)}
      />
    );

  const pages = document.body.sections.filter((s) => sectionStage(s) === stage);
  const current = pages[Math.min(page, pages.length - 1)];
  const last = page >= pages.length - 1;
  const signedAt = (blockId: string) =>
    document.signatures.find((s) => s.blockId === blockId)?.signedAt ?? null;
  const patientSigned = (section: ConsentSection) =>
    section.blocks.some(
      (b) => b.type === 'signature' && b.by === 'patient' && signedAt(b.id),
    );
  const labels = new Map(
    answerableBlocks(document.body).map((b) => [b.id, b.label]),
  );
  const missingOnPage = missingAnswers(
    { sections: [current] },
    answers,
    stage,
    'patient',
  );
  const unsignedOnPage = current.blocks
    .filter((b) => b.type === 'signature' && b.by === 'patient')
    .filter((b) => !signedAt(b.id))
    .map((b) => b.id);
  const pageDone = missingOnPage.length === 0 && unsignedOnPage.length === 0;
  // Every required answer of the step still missing, the doctor's too.
  const missingStep = missingAnswers(document.body, answers, stage);
  const missingStepOnPage = missingAnswers(
    { sections: [current] },
    answers,
    stage,
  );
  const missingHere = new Set(
    reveal === 'doctor'
      ? missingStepOnPage
      : reveal === 'patient'
        ? missingOnPage
        : [],
  );
  // On the last page the doctor fills in her part too, so the page's note
  // counts her answers and matches the count by her signature.
  const noteMissing = last ? missingStepOnPage : missingOnPage;

  /** Highlights what the page still needs and puts the cursor on the first. */
  function showMissing() {
    setReveal('patient');
    setTarget([...missingOnPage, ...unsignedOnPage][0] ?? null);
  }

  /**
   * Aplică semnătura mea with answers missing: marks them all and opens
   * the page of the first one, with the cursor on it.
   */
  function showMissingForDoctor() {
    const [first] = missingStep;
    const at = pages.findIndex((s) => s.blocks.some((b) => b.id === first));
    if (at >= 0 && at !== page) {
      setPage(at);
      setError(null);
    }
    setReveal('doctor');
    setTarget(first);
  }

  function change(blockId: string, value: string | string[]) {
    setAnswers((now) => ({ ...now, [blockId]: value }));
  }

  /** Saves in order; signing waits for every save before it. */
  function commit(blockId: string, value: string | string[]) {
    const open = stage as ConsentStage;
    saves.current = saves.current
      .then(() =>
        consentsApi.saveAnswers(document.id, open, { [blockId]: value }),
      )
      .then(setDocument)
      .catch((err: unknown) => setError(codeOf(err)));
  }

  async function run(action: () => Promise<ConsentDocument>) {
    setBusy(true);
    setError(null);
    try {
      await saves.current;
      const latest = await action();
      setDocument(latest);
      if (openStage(latest) !== stage) {
        setAnswers(latest.answers);
        setPage(0);
        window.scrollTo?.({ top: 0 });
      }
    } catch (err) {
      setError(codeOf(err));
    } finally {
      setBusy(false);
    }
  }

  /** The patient signs one place; on the post sheet the copy is set first. */
  const signPatient = (blockId: string, image: string) =>
    run(async () => {
      if (stage === 'after')
        await consentsApi.setCopy(
          document.id,
          copyWanted && copyEmail.trim() ? copyEmail.trim() : null,
        );
      return consentsApi.sign(document.id, blockId, image);
    });

  const signDoctor = () => run(() => consentsApi.signAsDoctor(document.id));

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

  function go(to: number) {
    setPage(to);
    setError(null);
    setReveal(null);
    window.scrollTo?.({ top: 0 });
  }

  // Said by her signature only when some are on other pages: the page's
  // own note already lists the ones above.
  const missingElsewhere = missingStep.some(
    (id) => !missingStepOnPage.includes(id),
  )
    ? missingStep.map((blockId) => labels.get(blockId) ?? blockId)
    : [];
  const patientDone = signatureBlocks(document.body)
    .filter((b) => b.stage === stage && b.by === 'patient')
    .every((b) => signedAt(b.id));

  return (
    <div ref={rootRef}>
      <Link
        to={back}
        className="inline-flex min-h-[44px] items-center text-wine underline"
      >
        {t('consents.back')}
      </Link>
      <h1 className="font-serif text-[28px] text-wine">
        {document.templateName}
      </h1>
      <p className="text-muted">
        {t('consents.version', { version: document.version })}
        {stage === 'after' && ` · ${t('consents.stage.after')}`}
        {' · '}
        {t('consents.page', { page: page + 1, total: pages.length })}
      </p>
      {document.status === 'signed' && (
        <PdfButton
          id={document.id}
          className="mt-2 inline-flex min-h-[44px] items-center text-wine underline"
        >
          {t('consents.openPdf')}
        </PdfButton>
      )}

      <section
        aria-labelledby={`s-${current.id}`}
        className="mt-6 space-y-4 rounded-2xl border border-line bg-ivory p-4"
      >
        <div>
          <h2
            id={`s-${current.id}`}
            className="font-serif text-[24px] text-wine"
          >
            {current.title}
          </h2>
          {current.intro && <p className="text-muted">{current.intro}</p>}
        </div>
        {current.blocks.map((block) => {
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
          if (block.type === 'signature') {
            const at = signedAt(block.id);
            if (at)
              return <SignedLine key={block.id} label={block.label} at={at} />;
            if (block.by === 'doctor')
              return (
                <p key={block.id} className="text-muted">
                  <span className="font-medium text-ink">{block.label}</span>:{' '}
                  {t('consents.doctorAtEnd')}
                </p>
              );
            return (
              <div key={block.id} data-block={block.id} className="space-y-3">
                {stage === 'after' && (
                  <CopyRequest
                    wanted={copyWanted}
                    email={copyEmail}
                    onWanted={setCopyWanted}
                    onEmail={setCopyEmail}
                  />
                )}
                <PatientSignature
                  id={block.id}
                  label={block.label}
                  busy={busy}
                  invalid={reveal !== null}
                  onSign={(image) =>
                    missingOnPage.length > 0
                      ? showMissing()
                      : signPatient(block.id, image)
                  }
                />
              </div>
            );
          }
          if (!isShown(block, answers)) return null;
          return (
            <div key={block.id} data-block={block.id}>
              <AnswerBlock
                block={block}
                value={answers[block.id]}
                editable={
                  block.stage === stage &&
                  !(block.by === 'patient' && patientSigned(current))
                }
                invalid={missingHere.has(block.id)}
                onChange={(next) => change(block.id, next)}
                onCommit={(next) => commit(block.id, next)}
              />
            </div>
          );
        })}
        {noteMissing.length > 0 && (
          <p role="note" className="text-wine">
            {noteMissing.length > 3
              ? t('consents.missingCount', { count: noteMissing.length })
              : t('consents.missing', {
                  fields: noteMissing
                    .map((id) => labels.get(id) ?? id)
                    .join(', '),
                })}
          </p>
        )}
      </section>

      {last && (
        <DoctorSignature
          // A new step asks for a new confirmation.
          key={stage}
          isOwner={isOwner}
          patientDone={patientDone}
          missing={missingElsewhere}
          complete={missingStep.length === 0}
          busy={busy}
          // The last signature also e-mails the copy, which takes a while.
          sending={stage === 'after' && Boolean(document.copyEmail)}
          onSign={signDoctor}
          onIncomplete={showMissingForDoctor}
        />
      )}

      {error && (
        <p role="alert" className="mt-4 text-wine">
          {errorMessage(error)}
        </p>
      )}
      {reveal !== null &&
        (reveal === 'doctor' ? missingStepOnPage.length > 0 : !pageDone) && (
          <p role="alert" className="mt-4 font-medium text-alert">
            {t('consents.pageMissing')}
          </p>
        )}

      <nav
        aria-label={t('consents.pages')}
        className="mt-6 flex items-center justify-between gap-3"
      >
        <button
          type="button"
          className={secondary}
          disabled={page === 0}
          onClick={() => go(page - 1)}
        >
          {t('consents.prev')}
        </button>
        {!last && (
          // Never disabled: on an incomplete page it shows what is missing.
          // It only looks dimmed until the page is complete.
          <button
            type="button"
            className={pageDone ? primary : `${primary} opacity-60`}
            aria-disabled={pageDone ? undefined : true}
            onClick={() => (pageDone ? go(page + 1) : showMissing())}
          >
            {t('consents.next')}
          </button>
        )}
      </nav>

      {document.status === 'draft' && document.signatures.length === 0 && (
        <Discard busy={busy} onDiscard={discard} />
      )}
    </div>
  );
}

function SignedLine({ label, at }: { label: string; at: string }) {
  return (
    <p className="text-ink">
      <span className="font-medium">{label}</span>:{' '}
      {t('consents.signedAt', { time: formatTime(at) })}
    </p>
  );
}

/**
 * One patient signature place: a pad and its own button. `invalid` marks
 * it, like a missing answer, once the patient tried to go on unsigned.
 */
function PatientSignature({
  id,
  label,
  busy,
  invalid,
  onSign,
}: {
  id: string;
  label: string;
  busy: boolean;
  invalid: boolean;
  onSign: (image: string) => void;
}) {
  const [image, setImage] = useState<string | null>(null);
  const hintId = `missing-${id}`;
  return (
    <div
      className={
        invalid ? 'rounded-xl border-2 border-alert bg-alert-soft p-3' : ''
      }
    >
      <p className={`font-medium ${invalid ? 'text-alert' : 'text-ink'}`}>
        {label}
      </p>
      <SignaturePad
        label={t('consents.padFor', { label })}
        clearLabel={t('consents.clear')}
        onChange={setImage}
      />
      {invalid && <MissingHint id={hintId} text={t('consents.signHere')} />}
      <button
        type="button"
        className={`${primary} mt-3`}
        disabled={busy || !image}
        onClick={() => image && onSign(image)}
      >
        {t('consents.patientSign')}
      </button>
    </div>
  );
}

/** At the end of each step: the doctor confirms and signs every place. */
function DoctorSignature({
  isOwner,
  patientDone,
  missing,
  complete,
  busy,
  sending,
  onSign,
  onIncomplete,
}: {
  isOwner: boolean;
  patientDone: boolean;
  /** Missing answers to name here: only when some are on other pages. */
  missing: string[];
  /** Every required answer of the step is given. */
  complete: boolean;
  busy: boolean;
  sending: boolean;
  onSign: () => void;
  /** Tapped with answers missing: the form shows them. */
  onIncomplete: () => void;
}) {
  const [confirmed, setConfirmed] = useState(false);
  // Tapped without the confirmation ticked: the box is marked.
  const [askConfirm, setAskConfirm] = useState(false);
  const confirmRef = useRef<HTMLInputElement>(null);
  const ready = complete && confirmed;
  const markConfirm = askConfirm && !confirmed;

  function tap() {
    if (!complete) return onIncomplete();
    if (!confirmed) {
      setAskConfirm(true);
      confirmRef.current?.focus({ preventScroll: true });
      confirmRef.current?.scrollIntoView?.({
        block: 'center',
        behavior: 'smooth',
      });
      return;
    }
    onSign();
  }

  return (
    <section
      aria-labelledby="doctor-title"
      className="mt-6 space-y-3 rounded-2xl border border-line bg-white p-4"
    >
      <h2 id="doctor-title" className="font-serif text-[24px] text-wine">
        {t('consents.doctorTitle')}
      </h2>
      {!patientDone && (
        <p className="text-muted">{t('consents.waitPatient')}</p>
      )}
      {patientDone && missing.length > 0 && (
        <p className="text-wine">
          {missing.length > 3
            ? t('consents.missingCount', { count: missing.length })
            : t('consents.missing', { fields: missing.join(', ') })}
        </p>
      )}
      {patientDone && !isOwner && (
        <p className="text-muted">{t('consents.ownerOnly')}</p>
      )}
      {patientDone && isOwner && (
        <>
          <div
            className={
              markConfirm
                ? 'rounded-xl border-2 border-alert bg-alert-soft p-3'
                : ''
            }
          >
            <label
              className={`flex items-start gap-3 ${markConfirm ? 'text-alert' : 'text-ink'}`}
            >
              <input
                ref={confirmRef}
                type="checkbox"
                className="mt-1 size-6 accent-wine"
                checked={confirmed}
                aria-invalid={markConfirm ? true : undefined}
                aria-describedby={markConfirm ? 'missing-confirm' : undefined}
                onChange={(e) => setConfirmed(e.target.checked)}
              />
              {t('consents.confirm')}
            </label>
            {markConfirm && (
              <MissingHint
                id="missing-confirm"
                text={t('consents.confirmFirst')}
              />
            )}
          </div>
          {/* Never disabled for what is missing: a tap shows it. It only
              looks dimmed until everything is ready. */}
          <button
            type="button"
            className={ready || busy ? primary : `${primary} opacity-60`}
            disabled={busy}
            aria-disabled={ready || busy ? undefined : true}
            aria-busy={busy || undefined}
            onClick={tap}
          >
            {busy ? (
              <>
                <Spinner />
                {t(sending ? 'consents.sending' : 'consents.signing')}
              </>
            ) : (
              t('consents.doctorSign')
            )}
          </button>
          {busy && (
            <p role="status" className="text-muted">
              {t(sending ? 'consents.sendingHint' : 'consents.signingHint')}
            </p>
          )}
        </>
      )}
    </section>
  );
}

/** A turning ring beside a label, while the server works. */
function Spinner() {
  return (
    <span
      aria-hidden="true"
      className="mr-3 inline-block size-5 animate-spin rounded-full border-2 border-current border-t-transparent motion-reduce:animate-pulse"
    />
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

/** Keeps the screen on where the browser allows it. */
function useWakeLock() {
  useEffect(() => {
    let lock: WakeLockSentinel | null = null;
    let live = true;
    const take = () => {
      if (document.visibilityState !== 'visible' || !navigator.wakeLock) return;
      navigator.wakeLock
        .request('screen')
        .then((taken) => {
          if (live) lock = taken;
          else void taken.release();
        })
        .catch(() => undefined);
    };
    take();
    document.addEventListener('visibilitychange', take);
    return () => {
      live = false;
      document.removeEventListener('visibilitychange', take);
      void lock?.release();
    };
  }, []);
}

/** Minutes since a time, counted up while the page is open. */
function useMinutesSince(from: string): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);
  return Math.max(0, Math.floor((now - Date.parse(from)) / 60_000));
}

function elapsed(minutes: number): string {
  return minutes < 60
    ? t('consents.pause.minutes', { minutes })
    : t('consents.pause.hours', {
        hours: Math.floor(minutes / 60),
        minutes: minutes % 60,
      });
}

/** Step 1 is signed: the tablet waits while the procedure is done. */
function Pause({
  document: doc,
  back,
  onResume,
}: {
  document: ConsentDocument;
  back: string;
  onResume: () => void;
}) {
  const since = doc.signedAt ?? doc.createdAt;
  const minutes = useMinutesSince(since);
  const [asking, setAsking] = useState(false);
  useWakeLock();
  return (
    <div>
      <h1 className="font-serif text-[28px] text-wine">{doc.templateName}</h1>
      <section
        aria-labelledby="pause-title"
        className="mt-6 space-y-4 rounded-2xl border border-line bg-ivory p-6 text-center"
      >
        <h2 id="pause-title" className="font-serif text-[26px] text-wine">
          {t('consents.pause.title')}
        </h2>
        <p className="text-ink">{t('consents.pause.signed')}</p>
        <p role="timer" className="text-[18px] font-semibold text-ink">
          {t('consents.pause.since', { time: formatTime(since) })} ·{' '}
          {elapsed(minutes)}
        </p>
        <p className="text-muted">{t('consents.pause.hint')}</p>
        <PdfButton
          id={doc.id}
          className="inline-flex min-h-[44px] items-center text-wine underline"
        >
          {t('consents.openPdf')}
        </PdfButton>
      </section>
      <div className="mt-6 flex flex-col gap-3">
        {asking ? (
          <div
            role="group"
            aria-label={t('consents.pause.confirm')}
            className="rounded-2xl border border-line bg-white p-4"
          >
            <p className="font-medium text-ink">
              {t('consents.pause.confirm')}
            </p>
            <div className="mt-3 flex flex-wrap gap-3">
              <button type="button" className={primary} onClick={onResume}>
                {t('consents.pause.yes')}
              </button>
              <button
                type="button"
                className={secondary}
                onClick={() => setAsking(false)}
              >
                {t('consents.pause.no')}
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            className={primary}
            onClick={() => setAsking(true)}
          >
            {t('consents.pause.resume')}
          </button>
        )}
        <Link to={back} className={secondary}>
          {t('consents.pause.later')}
        </Link>
      </div>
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
        <PdfButton id={document.id} className={primary}>
          {t('consents.openPdf')}
        </PdfButton>
        {document.status === 'completed' && (
          <PdfButton id={document.id} part="post" className={secondary}>
            {t('consents.openPostPdf')}
          </PdfButton>
        )}
      </div>
      {/* A refusal means no procedure, so no copy goes out. */}
      {document.status === 'completed' && (
        <CopyPanel document={document} suggested={email} />
      )}
    </div>
  );
}
