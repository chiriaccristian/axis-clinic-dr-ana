import { t } from '@org/dentaxlab-app-util-i18n';
import { useEffect, useRef, useState } from 'react';
import { workIdFromScan } from './scan-target';

/** Reads the text of a QR code in the current video frame, if there is one. */
type Decoder = (video: HTMLVideoElement) => Promise<string | null>;

/** The browser's own detector (Chrome on Android); not in every DOM typing. */
interface NativeDetector {
  detect(source: HTMLVideoElement): Promise<{ rawValue: string }[]>;
}
interface NativeDetectorClass {
  new (options: { formats: string[] }): NativeDetector;
  getSupportedFormats(): Promise<string[]>;
}

/** Frames are scaled down to this width before jsQR reads them. */
const DECODE_WIDTH = 640;
/** Pause between two reads: fast enough to feel instant, easy on battery. */
const SCAN_INTERVAL_MS = 150;

async function createDecoder(): Promise<Decoder> {
  const Native = (globalThis as { BarcodeDetector?: NativeDetectorClass })
    .BarcodeDetector;
  if (Native) {
    try {
      if ((await Native.getSupportedFormats()).includes('qr_code')) {
        const detector = new Native({ formats: ['qr_code'] });
        return async (video) =>
          (await detector.detect(video))[0]?.rawValue ?? null;
      }
    } catch {
      // Fall through to jsQR.
    }
  }
  // Safari has no BarcodeDetector: decode in JavaScript, loaded on demand.
  const { default: jsQR } = await import('jsqr');
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d', { willReadFrequently: true });
  return async (video) => {
    if (!context || !video.videoWidth) return null;
    const scale = Math.min(1, DECODE_WIDTH / video.videoWidth);
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    context.drawImage(video, 0, 0, canvas.width, canvas.height);
    const image = context.getImageData(0, 0, canvas.width, canvas.height);
    return (
      jsQR(image.data, image.width, image.height, {
        inversionAttempts: 'dontInvert',
      })?.data ?? null
    );
  };
}

export type CameraProblem =
  'insecure' | 'denied' | 'noCamera' | 'busy' | 'generic';

export function cameraProblem(error: unknown): CameraProblem {
  // DOMException is not an Error subclass in every browser: read `name`.
  const name =
    typeof error === 'object' && error !== null && 'name' in error
      ? String(error.name)
      : '';
  if (name === 'NotAllowedError' || name === 'SecurityError') return 'denied';
  if (name === 'NotFoundError' || name === 'OverconstrainedError')
    return 'noCamera';
  if (name === 'NotReadableError' || name === 'AbortError') return 'busy';
  return 'generic';
}

/**
 * Full-screen camera view inside the app. Opens the back camera, reads QR
 * codes and hands over the first one that names a work. Every frame stays
 * on the phone; the camera is switched off as soon as the view closes.
 */
export function QrScanner({
  onWork,
  onClose,
}: {
  onWork: (workId: string) => void;
  onClose: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const [problem, setProblem] = useState<CameraProblem | null>(null);
  const [notAWork, setNotAWork] = useState(false);
  const [ready, setReady] = useState(false);
  // The latest callbacks, so the camera is not restarted on every render.
  const onWorkRef = useRef(onWork);
  onWorkRef.current = onWork;

  useEffect(() => {
    let stopped = false;
    let stream: MediaStream | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const start = async () => {
      if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
        setProblem('insecure');
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false,
        });
      } catch (error) {
        if (!stopped) setProblem(cameraProblem(error));
        return;
      }
      const video = videoRef.current;
      if (stopped || !video) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      video.srcObject = stream;
      try {
        await video.play();
      } catch {
        // Autoplay of a muted inline video is allowed; ignore odd refusals.
      }
      const decode = await createDecoder();
      if (stopped) return;
      setReady(true);
      let lastText = '';
      const tick = async () => {
        if (stopped) return;
        let text: string | null = null;
        try {
          text = await decode(video);
        } catch {
          text = null;
        }
        if (stopped) return;
        if (text) {
          const workId = workIdFromScan(text);
          if (workId) {
            stopped = true;
            onWorkRef.current(workId);
            return;
          }
          if (text !== lastText) setNotAWork(true);
          lastText = text;
        }
        timer = setTimeout(tick, SCAN_INTERVAL_MS);
      };
      void tick();
    };

    void start();
    return () => {
      stopped = true;
      clearTimeout(timer);
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t('scan.title')}
      className="fixed inset-0 z-[20] flex flex-col bg-black text-white"
    >
      <div className="flex items-center justify-between gap-3 px-4 pt-[calc(8px+env(safe-area-inset-top))] pb-2">
        <h2 className="text-[17px] font-medium">{t('scan.title')}</h2>
        <button
          ref={closeRef}
          type="button"
          onClick={onClose}
          className="min-h-[44px] min-w-[44px] cursor-pointer rounded-full border border-white/40 bg-transparent px-4 text-[15px] text-white"
        >
          {t('scan.close')}
        </button>
      </div>

      <div className="relative flex-1 overflow-hidden">
        {problem ? (
          <div
            role="alert"
            className="mx-auto max-w-[420px] p-6 text-[16px] leading-relaxed"
          >
            <p className="font-medium">{t(`scan.problem.${problem}`)}</p>
            {problem === 'denied' && (
              <p className="mt-3 text-white/80">
                {t('scan.problem.deniedHelp')}
              </p>
            )}
          </div>
        ) : (
          <>
            <video
              ref={videoRef}
              muted
              playsInline
              autoPlay
              aria-hidden="true"
              className="absolute inset-0 h-full w-full object-cover"
            />
            {/* The square the code should sit in. */}
            <div
              aria-hidden="true"
              className="absolute top-1/2 left-1/2 h-[min(70vw,300px)] w-[min(70vw,300px)] -translate-x-1/2 -translate-y-1/2 rounded-2xl border-4 border-white/90 shadow-[0_0_0_100vmax_rgba(0,0,0,0.45)]"
            />
          </>
        )}
      </div>

      {!problem && (
        <p
          role="status"
          className="px-6 pt-3 pb-[calc(20px+env(safe-area-inset-bottom))] text-center text-[15px]"
        >
          {!ready
            ? t('scan.starting')
            : notAWork
              ? t('scan.notAWork')
              : t('scan.hint')}
        </p>
      )}
    </div>
  );
}
