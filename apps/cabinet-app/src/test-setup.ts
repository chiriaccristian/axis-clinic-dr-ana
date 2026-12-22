// jsdom has no scrolling; ScrollRestoration calls window.scrollTo.
window.scrollTo = () => undefined;
