import { tracking } from '../content/site-content';

/**
 * Google tag (gtag.js) loader shared by GA4 and Google Ads.
 *
 * Tags are configured only after the matching consent (Consent Mode defaults
 * to "denied" in index.html). The Ads booking conversion fires when a visitor
 * starts a booking, not on every page view.
 */

export type BookingMethod = 'whatsapp' | 'phone' | 'email' | 'form';

/**
 * Who a contact click is for. Patients (`aesthetics`, `surgery`, `general`)
 * count as a booking start in Google Ads; `partner` (dentists and clinics
 * asking about a collaboration) never does.
 */
export type ContactAudience = 'aesthetics' | 'surgery' | 'general' | 'partner';

type GtagWindow = typeof window & {
  dataLayer?: unknown[];
  gtag?: (...args: unknown[]) => void;
};

const GTAG_SCRIPT_ID = 'google-tag-script';
const NAVIGATION_FALLBACK_MS = 800;
const configured = new Set<string>();

function gtag(...args: unknown[]) {
  const scope = window as GtagWindow;
  scope.dataLayer = scope.dataLayer ?? [];
  if (typeof scope.gtag !== 'function') {
    scope.gtag = function () {
      // gtag.js expects the `arguments` object, not an array.
      // eslint-disable-next-line prefer-rest-params
      scope.dataLayer?.push(arguments);
    };
  }
  scope.gtag(...args);
}

/** Loads gtag.js once and configures the given tag ID. */
export function loadGoogleTag(id: string) {
  if (typeof window === 'undefined' || configured.has(id)) {
    return;
  }

  if (configured.size === 0) {
    gtag('js', new Date());
  }
  configured.add(id);
  gtag('config', id);

  if (!document.getElementById(GTAG_SCRIPT_ID)) {
    const script = document.createElement('script');
    script.id = GTAG_SCRIPT_ID;
    script.async = true;
    script.src = `https://www.googletagmanager.com/gtag/js?id=${id}`;
    document.head.appendChild(script);
  }
}

/**
 * Sends the Google Ads booking conversion (only with marketing consent).
 * `onDone` runs once the hit is sent, or after a short fallback, so that a
 * navigation to WhatsApp / tel: / mailto: does not cut the request.
 */
export function trackBookingConversion(
  method: BookingMethod,
  onDone?: () => void,
) {
  if (typeof window === 'undefined' || !configured.has(tracking.googleAdsId)) {
    onDone?.();
    return;
  }

  let finished = false;
  const finish = () => {
    if (finished) return;
    finished = true;
    onDone?.();
  };

  const { sendTo, value, currency } = tracking.bookingConversion;
  gtag('event', 'conversion', {
    send_to: sendTo,
    value,
    currency,
    booking_method: method,
    event_callback: finish,
  });

  if (onDone) {
    window.setTimeout(finish, NAVIGATION_FALLBACK_MS);
  }
}

/** Names of the GA4 events sent from the surgery hub, aesthetics and contact pages. */
export type SiteEvent =
  | 'contact_intent'
  | 'omf_consultation_click'
  | 'omf_collaboration_click'
  | 'omf_whatsapp_click'
  | 'omf_email_click'
  | 'omf_service_details_click'
  | 'aesthetics_booking_click'
  | 'aesthetics_procedures_click'
  | 'aesthetics_procedure_details_click'
  | 'aesthetics_contact_click'
  | 'contact_whatsapp_click'
  | 'contact_phone_click'
  | 'contact_email_click'
  | 'contact_location_click'
  | 'contact_professional_click';

/**
 * Sends a GA4 event (only with statistics consent, when GA4 is configured).
 * Parameters carry the page section or the service slug, never personal data
 * or message contents.
 */
export function trackEvent(
  name: SiteEvent,
  params: Record<string, string> = {},
) {
  if (
    typeof window === 'undefined' ||
    !configured.has(tracking.googleAnalyticsId)
  ) {
    return;
  }
  gtag('event', name, { ...params, send_to: tracking.googleAnalyticsId });
}

/**
 * One contact click (WhatsApp, phone, e-mail): a GA4 `contact_intent` event
 * with the audience and the channel, plus the Ads booking conversion for
 * patients only. A click is an intent, not a confirmed appointment. `onDone`
 * always runs, whatever the consent, so the visitor is never blocked.
 */
export function trackContact(
  audience: ContactAudience,
  method: BookingMethod,
  onDone?: () => void,
) {
  trackEvent('contact_intent', { audience, method });
  if (audience === 'partner') {
    onDone?.();
    return;
  }
  trackBookingConversion(method, onDone);
}
