/** Outline icons of the bottom tab bar; hidden from screen readers. */
const iconProps = {
  'aria-hidden': true,
  viewBox: '0 0 24 24',
  className: 'h-6 w-6 sm:hidden',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.6,
} as const;

export function CalendarIcon() {
  return (
    <svg {...iconProps}>
      <rect x="3.5" y="5" width="17" height="15" rx="2" />
      <path d="M3.5 10h17M8 3v4M16 3v4" strokeLinecap="round" />
    </svg>
  );
}

export function PatientsIcon() {
  return (
    <svg {...iconProps}>
      <circle cx="12" cy="8" r="3.5" />
      <path d="M5 20c.7-3.8 3.4-5.8 7-5.8s6.3 2 7 5.8" />
    </svg>
  );
}

export function MoneyIcon() {
  return (
    <svg {...iconProps}>
      <rect x="3" y="6" width="18" height="12" rx="2" />
      <circle cx="12" cy="12" r="2.5" />
    </svg>
  );
}

export function SettingsIcon() {
  return (
    <svg {...iconProps}>
      <circle cx="12" cy="12" r="3" />
      <path
        d="M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M5.6 18.4l1.8-1.8M16.6 7.4l1.8-1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}
