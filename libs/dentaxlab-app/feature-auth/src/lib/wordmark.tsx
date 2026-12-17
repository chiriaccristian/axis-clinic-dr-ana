import { t } from '@org/dentaxlab-app-util-i18n';

/**
 * The app name as the logo draws it: "Denta" and "Lab" in the text colour,
 * the "X" in the brand teal. Screen readers hear the plain name.
 */
export function Wordmark({ className = '' }: { className?: string }) {
  const name = t('app.name');
  const x = name.indexOf('X');
  if (x < 0) return <span className={className}>{name}</span>;
  return (
    <span className={`font-semibold tracking-[-0.02em] ${className}`}>
      {name.slice(0, x)}
      <span className="text-brand">X</span>
      {name.slice(x + 1)}
    </span>
  );
}
