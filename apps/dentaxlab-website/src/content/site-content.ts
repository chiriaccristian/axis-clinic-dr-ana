/**
 * Every text shown on dentaxlab.ro lives here, in Romanian.
 * Components only lay it out, so copy changes never touch the markup.
 */

export type IconName =
  | 'plus'
  | 'qr'
  | 'scan'
  | 'check'
  | 'cash'
  | 'calendar'
  | 'list'
  | 'doctor'
  | 'money'
  | 'mail'
  | 'team';

/** Work statuses as the CRM shows them; each one has its own colour token. */
export type WorkStatus =
  'received' | 'inProgress' | 'ready' | 'delivered' | 'paid';

export const statusLabels: Record<WorkStatus, string> = {
  received: 'Primită',
  inProgress: 'În lucru',
  ready: 'Gata',
  delivered: 'Livrată',
  paid: 'Plătită',
};

export const site = {
  name: 'DentaXLab',
  url: 'https://dentaxlab.ro/',
  /**
   * TEMPORARY: points to the test app until the CRM goes live in production.
   * TODO(production): change back to 'https://app.dentaxlab.ro'.
   */
  appUrl: 'https://test.dentaxlab.ro',
  tagline: 'From prescription to perfection.',
  /** Shown in the demo section; set a field to null to hide it. */
  contact: {
    /** As displayed on the page. */
    phone: '0749 059 037' as string | null,
    /** International form for the tel: link. */
    phoneLink: '+40749059037',
    email: 'contact@dentaxlab.ro' as string | null,
  },
};

export const navigation = {
  links: [
    { href: '#flux', label: 'Cum circulă o lucrare' },
    { href: '#functii', label: 'Funcții' },
    { href: '#roluri', label: 'Roluri' },
    { href: '#telefon', label: 'Pe telefon' },
  ],
  cta: { href: '#demo', label: 'Cere o demonstrație' },
};

export const hero = {
  title: 'Fiecare lucrare din laborator, urmărită de la comandă la livrare.',
  lead: 'DentaXLab înlocuiește registrul lunar din Excel cu o aplicație pe care toată echipa o are în buzunar: lucrări, medici, prețuri și încasări, la zi, în același loc.',
  primaryCta: { href: '#demo', label: 'Cere o demonstrație' },
  secondaryCta: { href: '#flux', label: 'Vezi cum funcționează' },
  facts: [
    'Pe telefon, tabletă și calculator',
    'Direct din browser',
    'În limba română',
  ],
  sampleNote: 'Date de exemplu, în tema întunecată a aplicației',
};

/** Fictional data for the phone mock-up in the hero. */
export const phoneMockup = {
  labName: 'Laborator demo',
  logout: 'Ieșire',
  title: 'Lucrări',
  month: 'Decembrie 2026',
  totals: [
    { label: 'Lucrări', value: '4' },
    { label: 'Total', value: '2.304,00 RON' },
    { label: 'Încasat', value: '230,00 RON' },
    { label: 'De încasat', value: '2.074,00 RON' },
  ],
  works: [
    {
      dates: '14.12 · termen 18.12',
      late: false,
      amount: '654,00 RON',
      doctor: 'Dr. Exemplu Unu',
      details: 'Pacient Unu · 3× CMC · A2',
      status: 'inProgress' as WorkStatus,
      paid: false,
    },
    {
      dates: '12.12 · termen 16.12',
      late: false,
      amount: '580,00 RON',
      doctor: 'Dr. Exemplu Doi',
      details: 'Pacient Doi · 2× CMC pe implant · A2',
      status: 'ready' as WorkStatus,
      paid: false,
    },
    {
      dates: '10.12 · termen 11.12',
      late: false,
      amount: '230,00 RON',
      doctor: 'Clinica Model',
      details: '1× Zirconiu full molar · A2',
      status: 'delivered' as WorkStatus,
      paid: true,
    },
    {
      dates: '02.12',
      late: true,
      amount: '840,00 RON',
      doctor: 'Dr. Exemplu Unu',
      details: 'Pacient Trei · 4× CMC · A2',
      status: 'received' as WorkStatus,
      paid: false,
    },
  ],
  lateLabel: 'întârziată',
  paidLabel: 'Plătită',
  unpaidLabel: 'Neplătită',
  tabs: [
    { label: 'Lucrări', icon: 'calendar' as IconName },
    { label: 'Servicii', icon: 'list' as IconName },
    { label: 'Medici', icon: 'doctor' as IconName },
    { label: 'Echipa', icon: 'team' as IconName },
  ],
};

/** Fictional work label, as printed by the CRM. */
export const qrLabel = {
  ariaLabel: 'Etichetă de lucrare cu cod QR',
  lab: 'Laborator demo',
  doctor: 'Dr. Exemplu Unu',
  patient: 'Pacient Unu',
  items: '3× CMC · A2',
  dates: '14.12.2026 → termen 18.12.2026',
  code: 'A0000001',
};

export const workFlow = {
  id: 'flux',
  title: 'O lucrare, cinci momente, zero foi pierdute',
  lead: 'Fiecare cutie care intră în laborator primește o fișă digitală și o etichetă. De acolo, oricine din echipă știe unde se află.',
  steps: [
    {
      icon: 'plus' as IconName,
      tone: 'received' as WorkStatus,
      title: 'Intră comanda',
      text: 'Medic, pacient, servicii din catalog, culoare și termen. Totalul se calculează singur.',
      statuses: ['received'] as WorkStatus[],
    },
    {
      icon: 'qr' as IconName,
      tone: 'inProgress' as WorkStatus,
      title: 'Se lipește eticheta',
      text: 'Tipărești eticheta cu cod QR și o pui pe cutie. Codul duce direct la lucrare.',
      statuses: [] as WorkStatus[],
    },
    {
      icon: 'scan' as IconName,
      tone: 'inProgress' as WorkStatus,
      title: 'Tehnicianul scanează',
      text: 'Din butonul + al telefonului scanează codul, deschide lucrarea și se trece pe ea.',
      statuses: ['inProgress'] as WorkStatus[],
    },
    {
      icon: 'check' as IconName,
      tone: 'ready' as WorkStatus,
      title: 'Gata și livrată',
      text: 'Starea se schimbă dintr-o atingere. Lucrările trecute de termen apar cu roșu.',
      statuses: ['ready', 'delivered'] as WorkStatus[],
    },
    {
      icon: 'cash' as IconName,
      tone: 'ready' as WorkStatus,
      title: 'Se încasează',
      text: 'Marchezi lucrarea plătită, iar luna arată imediat cât e încasat și cât mai e de încasat.',
      statuses: ['paid'] as WorkStatus[],
    },
  ],
};

export const features = {
  id: 'functii',
  title: 'Tot ce ținea registrul din Excel, plus ce nu putea',
  items: [
    {
      icon: 'calendar' as IconName,
      title: 'Registru lunar de lucrări',
      text: 'Treci de la o lună la alta, cauți după pacient sau medic și filtrezi după stare și plată.',
    },
    {
      icon: 'qr' as IconName,
      title: 'Etichete și scaner QR',
      text: 'Etichetă tipărită pentru fiecare lucrare și scaner integrat în aplicație, fără alt program.',
    },
    {
      icon: 'list' as IconName,
      title: 'Catalog de servicii cu prețuri',
      text: 'Servicii pe categorii, cu preț în lei. Lista de prețuri existentă se lipește dintr-o dată.',
    },
    {
      icon: 'doctor' as IconName,
      title: 'Medici și clinici',
      text: 'Clienții laboratorului într-o singură listă. Un medic nou se adaugă direct din formularul lucrării.',
    },
    {
      icon: 'money' as IconName,
      title: 'Totaluri și încasări',
      text: 'Pentru fiecare lună: număr de lucrări, total, încasat și de încasat. Prețul rămâne fixat pe lucrare chiar dacă schimbi catalogul.',
    },
    {
      icon: 'mail' as IconName,
      title: 'Echipă prin invitație',
      text: 'Fiecare coleg primește pe e-mail o invitație cu numele laboratorului și rolul lui.',
    },
  ],
};

export const roles = {
  id: 'roluri',
  title: 'Fiecare vede ce îi trebuie',
  items: [
    {
      title: 'Manager laborator',
      subtitle: 'Conduce laboratorul și banii',
      highlighted: true,
      can: [
        'Adaugă, modifică și șterge lucrări',
        'Stabilește catalogul de servicii și prețurile',
        'Marchează plățile și urmărește încasările lunii',
        'Invită colegii și le gestionează conturile',
      ],
      cannot: [] as string[],
    },
    {
      title: 'Tehnician',
      subtitle: 'Lucrează pe cutii, nu pe hârtii',
      highlighted: false,
      can: [
        'Vede registrul laboratorului',
        'Adaugă lucrări noi, cu prețurile din catalog',
        'Adaugă un medic nou când apare',
        'Se trece singur pe o lucrare, până la trei tehnicieni pe lucrare',
        'Schimbă starea lucrării',
      ],
      cannot: ['Nu modifică prețuri, plăți sau catalogul'],
    },
  ],
  note: 'Fiecare laborator are datele lui, separate de ale celorlalți.',
};

export const mobile = {
  id: 'telefon',
  title: 'Gândit pentru telefonul din laborator',
  lead: 'Tehnicienii au mâinile ocupate și telefonul aproape. DentaXLab e construit întâi pentru ecranul mic, apoi pentru calculatorul din birou.',
  menuLabel: 'Meniul butonului +',
  menu: [
    { icon: 'plus' as IconName, label: 'Adaugă lucrare' },
    { icon: 'scan' as IconName, label: 'Scanează cod QR' },
  ],
  points: [
    {
      title: 'Butonul +',
      text: 'Lucrare nouă sau scanare QR, de oriunde din aplicație.',
    },
    {
      title: 'Navigare jos',
      text: 'Lucrări, servicii, medici și echipă la îndemâna degetului mare.',
    },
    {
      title: 'Butoane mari',
      text: 'Ușor de atins, cu text mare și clar, gândit pentru lucrul în picioare.',
    },
    {
      title: 'Luminos sau întunecat',
      text: 'Fiecare utilizator își alege aspectul, sau îl lasă după telefon.',
    },
  ],
};

export const gettingStarted = {
  title: 'Pornești în aceeași zi',
  steps: [
    {
      title: 'Lipești lista de prețuri',
      text: 'Copiezi serviciile și prețurile din Excel și le lipești în catalog. Dublurile se rezolvă automat.',
    },
    {
      title: 'Lipești lista de medici',
      text: 'Numele clienților se importă la fel, dintr-o listă copiată.',
    },
    {
      title: 'Inviți echipa',
      text: 'Trimiți invitații tehnicienilor, iar ei intră de pe telefon și încep cu prima lucrare.',
    },
  ],
};

export const demo = {
  id: 'demo',
  title: 'Vrei să vezi DentaXLab cu lucrările laboratorului tău?',
  text: 'Îți arătăm aplicația pe telefonul tău și te ajutăm să încarci lista de prețuri și medicii.',
  phoneLabel: 'Telefon',
  emailLabel: 'E-mail',
  appCta: 'Intră în aplicație',
};
