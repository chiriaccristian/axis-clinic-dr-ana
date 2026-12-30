import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';

/** How long the page keeps the anchored section in place while it settles. */
const SETTLE_MS = 3000;

/**
 * Keeps the section named in the URL hash (for example
 * `/chirurgie-maxilo-faciala#colaborari-medicale`) at the top of the screen
 * after a page load. The browser jumps to it once, before fonts, styles and
 * images change the height of the page, so without this the visitor ends up
 * far from the section (often at the top of the page). The page stops
 * following the section as soon as the visitor scrolls, taps or uses keys.
 */
export function useAnchorOnLoad() {
  useEffect(() => {
    const id = decodeURIComponent(window.location.hash.slice(1));
    if (!id || !document.getElementById(id)) {
      return;
    }

    let active = true;
    const align = () => {
      if (active) {
        document.getElementById(id)?.scrollIntoView({ block: 'start' });
      }
    };
    const stop = () => {
      active = false;
    };

    const userEvents = ['wheel', 'touchstart', 'keydown', 'mousedown'] as const;
    userEvents.forEach((name) =>
      window.addEventListener(name, stop, { passive: true, once: true }),
    );

    align();
    const frame = requestAnimationFrame(align);
    window.addEventListener('load', align);
    void document.fonts?.ready.then(align);
    const observer =
      typeof ResizeObserver === 'undefined'
        ? undefined
        : new ResizeObserver(align);
    observer?.observe(document.body);
    const timer = window.setTimeout(() => {
      stop();
      observer?.disconnect();
    }, SETTLE_MS);

    return () => {
      stop();
      cancelAnimationFrame(frame);
      window.clearTimeout(timer);
      observer?.disconnect();
      window.removeEventListener('load', align);
      userEvents.forEach((name) => window.removeEventListener(name, stop));
    };
  }, []);
}

/**
 * Target of the footer's "Înapoi sus" link. The document has
 * `<base href="/">`, so a bare `#top` would open the home page; the link
 * keeps the current path instead.
 */
export function useBackToTopHref() {
  return `${useLocation().pathname}#top`;
}
