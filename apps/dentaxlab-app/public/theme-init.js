// Applies the saved theme before the app renders, so a dark theme never
// flashes light. Kept in sync with libs/dentaxlab-app/feature-users/src/lib/theme.ts (same key and values).
(function () {
  let choice = 'light';
  try {
    choice = localStorage.getItem('dentaxlab.theme') || 'light';
  } catch {
    // Storage blocked: keep the default.
  }
  const dark =
    choice === 'dark' ||
    (choice === 'system' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
})();
