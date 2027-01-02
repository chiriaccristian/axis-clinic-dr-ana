type ProcedurePrice = {
  label: string;
  value: string;
};

export type ProcedureFaq = {
  question: string;
  answer: string;
};

export type Procedure = {
  slug: string;
  title: string;
  description: string;
  metaTitle: string;
  metaDescription: string;
  intro: string;
  details: string[];
  product?: string;
  /** Other names patients search for (e.g. „Botox”), used in structured data. */
  alternateNames?: string[];
  pricing: ProcedurePrice[];
  /** What the lowest price on the card refers to (e.g. „1 zonă”, „0,5 ml”). */
  priceUnit?: string;
  /** Name inside a sentence; defaults to the title in lower case. */
  nameInSentence?: string;
  faq?: ProcedureFaq[];
};

export function priceFrom(procedure: Procedure): string | undefined {
  if (!procedure.pricing?.length) {
    return undefined;
  }

  const amounts = procedure.pricing
    .map((price) =>
      Number(
        price.value
          .replace(/[^\d,.]/g, '')
          .replace(/\./g, '')
          .replace(',', '.'),
      ),
    )
    .filter((amount) => Number.isFinite(amount) && amount > 0);

  if (!amounts.length) {
    return undefined;
  }

  const min = Math.min(...amounts);
  return `de la ${min.toLocaleString('ro-RO')} lei`;
}

export interface Value {
  title: string;
  description: string;
}

export interface Testimonial {
  quote: string;
  /** Short display name (first name + initial), shown only with consent. */
  author?: string;
  source?: string;
}

export const brand = {
  name: 'Facial Harmony Clinic',
  subtitle: 'by Dr. Ana',
  fullName: 'Facial Harmony Clinic by Dr. Ana',
  city: 'Galați',
  logoSrc: '/logo.svg',
  topbarLeft: 'Facial Harmony Clinic by Dr. Ana · Galați',
  phone: '+40 756 599 985',
  whatsapp: '40756599985',
  email: 'contact@drana.ro',
  addressName: 'ELIA Clinic',
  address: 'Strada Cosminului nr. 13',
  mapsHref:
    'https://www.google.com/maps/search/?api=1&query=Strada%20Cosminului%2013%2C%20Gala%C8%9Bi',
  instagram:
    'https://www.instagram.com/facial_harmony_by_dr_ana?igsh=MWwxNmFqbzF6ZnFqcw%3D%3D&utm_source=qr',
  facebook: 'https://www.facebook.com/share/1F8ECLDVkN/?mibextid=wwXIfr',
};

/**
 * Identity shown in the top bar and header of the surgery pages:
 * the same DA mark in slate, under the "Harmony Clinic by Dr. Ana" family.
 */
export const surgicalBrand = {
  name: 'Surgical Harmony Clinic',
  subtitle: 'by Dr. Ana',
  logoSrc: '/logo-surgical.svg',
  instagram: 'https://www.instagram.com/surgical_harmony_by_dr_ana/',
};

/** An Instagram account of one line of practice, with the label shown beside it. */
export interface InstagramAccount {
  label: string;
  href: string;
}

/**
 * Each line of practice has its own Instagram account. Surgery pages link only
 * to the surgery account, aesthetics pages only to the aesthetics one, and the
 * shared pages (home, about, contact) show both, labelled.
 */
export const instagramAccounts = {
  aesthetics: { label: 'Estetică', href: brand.instagram },
  surgery: { label: 'Chirurgie', href: surgicalBrand.instagram },
} satisfies Record<string, InstagramAccount>;

/** `tel:` link of the brand phone, so it can be called with one tap. */
export function phoneHref(phone: string = brand.phone) {
  return `tel:${phone.replace(/\s/g, '')}`;
}

export function whatsappHref(message: string) {
  return `https://wa.me/${brand.whatsapp}?text=${encodeURIComponent(message)}`;
}

/**
 * Google tags. GA4 loads after consent for statistics, Google Ads after
 * consent for marketing (Consent Mode defaults are set in index.html).
 */
export const tracking = {
  googleAnalyticsId: 'G-7PYZC9VG77',
  googleAdsId: 'AW-988537785',
  /** Sent when a visitor starts a booking (WhatsApp, phone, email, form). */
  bookingConversion: {
    sendTo: 'AW-988537785/yW9YCKaRzsMdELnHr9cD',
    value: 1.0,
    currency: 'RON',
  },
};

/**
 * Seasonal aesthetics promotion, shown as a section of the aesthetics page
 * only (no pop-up, never on other pages). After `endsAt` it is no longer
 * shown; replace this entry for the next campaign.
 */
export const promo = {
  id: 'oferte-decembrie-2026',
  /** Last moment the promo is shown (Europe/Bucharest, EET = UTC+2). */
  endsAt: '2026-12-31T23:59:59+02:00',
  dialogLabel: 'Ofertele lunii decembrie',
  image: {
    base: '/oferte-decembrie',
    width: 1024,
    height: 1024,
    alt: 'Ofertele lunii decembrie la Facial Harmony by Dr. Ana: First Glow, o ședință de biorevitalizare facială, 349 lei; Natural Lips, augmentare buze cu acid hialuronic până la 1 ml, 990 lei; Soft Expression, tratament cu toxină botulinică pe 3 zone, 999 lei; Skin Renewal, 3 ședințe de biorevitalizare facială, 990 lei. Pachete valabile în luna decembrie.',
  },
  ctaLabel: 'Programează-te pe WhatsApp',
  ctaHint: 'Ai întrebări? Scrie-ne pe WhatsApp.',
  whatsappMessage:
    'Bună ziua! Am văzut ofertele lunii decembrie și aș dori să fac o programare / să pun câteva întrebări.',
};

/** Site paths. Every page links through these, so a path changes in one place. */
export const paths = {
  home: '/',
  about: '/despre',
  contact: '/contact',
  aesthetics: '/estetica-faciala',
  surgery: '/chirurgie-maxilo-faciala',
  collaborations: '/colaborari-medicale',
} as const;

export function aestheticsProcedurePath(slug: string) {
  return `${paths.aesthetics}/${slug}`;
}

export function surgeryServicePath(slug: string) {
  return `${paths.surgery}/${slug}`;
}

export type NavKey =
  'about' | 'aesthetics' | 'surgery' | 'collaborations' | 'contact';

export const navLinks: { id: NavKey; label: string; href: string }[] = [
  { id: 'about', label: 'Despre Dr. Ana', href: paths.about },
  { id: 'aesthetics', label: 'Estetică facială', href: paths.aesthetics },
  { id: 'surgery', label: 'Chirurgie maxilo-facială', href: paths.surgery },
  {
    id: 'collaborations',
    label: 'Colaborări medicale',
    href: paths.collaborations,
  },
  { id: 'contact', label: 'Contact', href: paths.contact },
];

export const doctor = {
  name: 'Dr. Ana',
  fullName: 'Dr. Ana Gavrilița',
  title: 'Medic specialist chirurgie orală și maxilo-facială',
  /** Line under the intro of every procedure and service page. */
  byline: 'Consultația și tratamentul sunt efectuate de',
  profileLink: 'Experiența profesională',
  training:
    'Experiență clinică și chirurgicală formată în spitalele universitare din Chişinău, Galați și Iași, precum și în practica privată de chirurgie orală și implantologie.',
};

export interface ResponsiveImage {
  /** Path prefix; files are `<base>-<width>.avif|webp` and `<base>.jpg`. */
  base: string;
  widths: number[];
  width: number;
  height: number;
  /** Tailwind object-position class used when the image is cropped. */
  positionClass: string;
  /** Alternative text when it differs from the default portrait description. */
  alt?: string;
  /** Frame shape where a block adapts to it (default portrait 2:3). */
  orientation?: 'portrait' | 'landscape' | 'square';
}

export const portraits = {
  /** Portrait on the aesthetics page hero. */
  aesthetics: {
    base: '/profil',
    widths: [480, 768, 1024],
    width: 768,
    height: 1024,
    positionClass: 'object-[center_18%]',
  },
  /** Portrait on the home page and the about page. */
  doctor: {
    base: '/dr-ana-portret',
    widths: [480, 768, 1020],
    width: 768,
    height: 1159,
    positionClass: 'object-[center_12%]',
  },
  /** Dr. Ana preparing a syringe (aesthetics hero, first photo on the page). */
  aestheticsHero: {
    base: '/dr-ana-estetica-seringa',
    widths: [480, 768, 1052],
    width: 768,
    height: 968,
    positionClass: 'object-[60%_center]',
    alt: 'Dr. Ana Gavrilița pregătind o seringă pentru un tratament de estetică facială',
  },
  /** Dr. Ana during an injectable treatment (aesthetics doctor block). */
  aestheticsTreatment: {
    base: '/dr-ana-estetica-tratament',
    widths: [480, 768, 886],
    width: 768,
    height: 768,
    positionClass: 'object-center',
    alt: 'Dr. Ana Gavrilița în timpul unui tratament injectabil de estetică facială',
    orientation: 'square',
  },
  /** Dr. Ana during an oral surgery procedure (surgery hub doctor block). */
  surgery: {
    base: '/dr-ana-chirurgie',
    widths: [480, 768, 953],
    width: 768,
    height: 1331,
    positionClass: 'object-[center_15%]',
    alt: 'Dr. Ana Gavrilița, cu lupe chirurgicale, în timpul unei intervenții de chirurgie orală',
  },
} satisfies Record<string, ResponsiveImage>;

/** Colour family of a direction; `sage` is kept for a future dental direction. */
export type DirectionTone = 'beige' | 'slate' | 'sage';

export interface Direction {
  id: 'aesthetics' | 'surgery';
  href: string;
  tone: DirectionTone;
  kicker: string;
  title: string;
  titleEm: string;
  description: string;
  highlights: string[];
  cta: string;
}

/** The doors on the home page, one per line of work. */
export const directions: Direction[] = [
  {
    id: 'aesthetics',
    href: paths.aesthetics,
    tone: 'beige',
    kicker: 'Facial Harmony by Dr. Ana',
    title: 'Estetică',
    titleEm: 'facială',
    description:
      'Tratamente medicale pentru frumusețea și naturalețea chipului.',
    highlights: [
      'Toxină botulinică',
      'Augmentarea buzelor',
      'Remodelare facială',
      'Biostimulare și biorevitalizare',
      'Tratamentul hiperhidrozei',
    ],
    cta: 'Descoperă procedurile',
  },
  {
    id: 'surgery',
    href: paths.surgery,
    tone: 'slate',
    kicker: 'Pentru pacienți și parteneri medicali',
    title: 'Chirurgie orală',
    titleEm: 'și maxilo-facială',
    description:
      'Expertiză chirurgicală pentru sănătatea orală și maxilo-facială.',
    highlights: [
      'Extracții chirurgicale',
      'Chirurgie dento-alveolară',
      'Implantologie',
      'Chirurgie preimplantară',
      'Patologie orală și maxilo-facială',
    ],
    cta: 'Descoperă serviciile',
  },
];

export interface HomeLink {
  label: string;
  /** A page or anchor; without it the link opens WhatsApp with `whatsapp`. */
  href?: string;
  whatsapp?: string;
  /** Set to `partner` for collaboration messages, which are not bookings. */
  audience?: 'partner';
}

/** Anchor of the procedures grid on the aesthetics page. */
export const aestheticsProceduresId = 'proceduri-estetice';

const bookingWhatsapp = 'Bună ziua! Aș dori să programez o consultație.';
const collaborationWhatsapp =
  'Bună ziua! Sunt medic stomatolog și aș dori să discutăm o colaborare.';

/** Id of the collaboration column on the home page, target of the collaboration buttons. */
export const homeCollaborationId = 'colaborari';

export const home = {
  metaTitle: 'Dr. Ana Gavrilița | Chirurgie OMF și Estetică Facială Galați',
  metaDescription:
    'Dr. Ana Gavrilița, medic specialist în chirurgie orală și maxilo-facială în Galați. Implantologie, estetică facială și colaborări medicale.',
  headerCta: 'Programează o consultație',
  bookingWhatsapp,
  title: 'Precizie medicală.',
  titleEm: 'Încredere. Continuitate.',
  intro:
    'Chirurgie orală și maxilo-facială, implantologie și estetică facială. Experiență medicală, tratamente personalizate și colaborare interdisciplinară.',
  /** Shortcuts shown on phones before the portrait, one per audience. */
  routes: [
    {
      tone: 'aesthetics',
      label: 'Estetică și tarife',
      href: `${paths.aesthetics}#${aestheticsProceduresId}`,
    },
    {
      tone: 'surgery',
      label: 'Chirurgie și implantologie',
      href: paths.surgery,
    },
    {
      tone: 'partner',
      label: 'Pentru medici și clinici',
      href: paths.collaborations,
    },
  ] as {
    tone: 'aesthetics' | 'surgery' | 'partner';
    label: string;
    href: string;
  }[],
  photoCaption: {
    name: doctor.fullName,
    title: 'Medic specialist în chirurgie orală și maxilo-facială',
  },
  facts: [
    {
      title: 'Experiență medicală',
      text: 'Experiență clinică și chirurgicală dobândită în centre universitare din Chișinău, Galați și Iași, precum și în practica privată.',
      link: { label: 'Despre Dr. Ana', href: paths.about },
    },
    {
      title: 'Pentru pacienți',
      text: 'Consultații de specialitate și tratamente adaptate nevoilor tale. O abordare medicală bazată pe precizie, transparență și încredere.',
      link: { label: 'Programează o consultație', whatsapp: bookingWhatsapp },
    },
    {
      id: homeCollaborationId,
      title: 'Pentru medici și clinici',
      text: 'Colaborări în chirurgie orală și maxilo-facială, implantologie și gestionarea cazurilor complexe. Suport chirurgical pentru practica dumneavoastră.',
      link: {
        label: 'Discută o colaborare',
        whatsapp: collaborationWhatsapp,
        audience: 'partner' as const,
      },
    },
  ] as { id?: string; title: string; text: string; link: HomeLink }[],
  closing: {
    title: 'Primul pas este o conversație.',
    text: 'Fie că ai nevoie de o consultație sau cauți un partener medical, sunt aici pentru a discuta.',
    primary: { label: 'Programează o consultație', whatsapp: bookingWhatsapp },
    secondary: {
      label: 'Discută o colaborare',
      whatsapp: collaborationWhatsapp,
      audience: 'partner' as const,
    },
    place: 'Galați, România',
  },
};

/**
 * Aesthetics page (/estetica-faciala). Prices, slugs and procedure pages come
 * from `procedures`; `cards` only adjusts the short copy shown on this page.
 */
export const aesthetics = {
  metaTitle: 'Estetică Facială Galați | Facial Harmony by Dr. Ana',
  metaDescription:
    'Estetică facială în Galați cu Dr. Ana Gavrilița. Augmentarea buzelor, biorevitalizare, remodelare facială și tratamente personalizate.',
  headerCta: 'Programează o consultație',
  whatsappMessage:
    'Bună ziua! Doresc să programez o consultație de estetică facială. Îmi puteți comunica disponibilitatea dumneavoastră?',
  hero: {
    eyebrow: 'Facial Harmony by Dr. Ana',
    title: 'Estetică facială în Galați',
    tagline: 'Chipul tău, cu grijă.',
    intro:
      'Tratamente estetice medicale, adaptate anatomiei și proporțiilor fiecărui chip. O abordare personalizată, cu respect pentru naturalețe și expresivitate.',
    doctorName: doctor.fullName,
    doctorTitle: 'Medic specialist în chirurgie orală și maxilo-facială',
    primary: 'Programează o consultație',
    secondary: 'Descoperă procedurile',
  },
  procedures: {
    eyebrow: 'Proceduri estetice medicale',
    title: 'Un plan pentru fiecare chip.',
    intro:
      'Descoperă tratamentele disponibile. Indicația și planul de tratament se stabilesc în urma consultației medicale.',
    cta: 'Detalii procedură',
    note: 'Prețul final se stabilește în funcție de indicația medicală, produsul utilizat și planul individual de tratament.',
    cards: {
      'toxina-botulinica': {
        description:
          'Tratamentul ridurilor de expresie, adaptat anatomiei și particularităților individuale.',
      },
      'augmentarea-buzelor': {
        description:
          'Contur, volum și echilibru cu acid hialuronic, în armonie cu proporțiile feței.',
      },
      sculptra: {
        title: 'Sculptra – Biostimulare',
        description:
          'Tratament medical destinat stimulării producției de colagen.',
      },
      'remodelare-faciala': {
        description:
          'Tratamente adaptate volumelor, conturului și proporțiilor faciale.',
      },
      mezoterapie: {
        description: 'Tratamente destinate hidratării și revitalizării pielii.',
      },
      biorevitalizare: {
        description:
          'Tratamente pentru îmbunătățirea calității și hidratării pielii.',
      },
      hiperhidroza: {
        description:
          'Evaluarea și tratamentul medical al transpirației excesive.',
      },
    } as Record<string, { title?: string; description: string }>,
  },
  concerns: {
    eyebrow: 'O abordare personalizată',
    title: 'Ce îți dorești să îmbunătățești?',
    intro:
      'Fiecare chip are particularități proprii. Alegerea unei proceduri începe cu înțelegerea obiectivelor tale și evaluarea medicală.',
    items: [
      {
        title: 'Riduri de expresie',
        text: 'Evaluarea liniilor de expresie și a opțiunilor terapeutice.',
      },
      {
        title: 'Volumul și conturul buzelor',
        text: 'Echilibru între formă, volum și proporțiile feței.',
      },
      {
        title: 'Fermitatea pielii',
        text: 'Evaluarea pierderii de elasticitate și a calității pielii.',
      },
      {
        title: 'Conturul facial',
        text: 'Evaluarea proporțiilor și a volumelor faciale.',
      },
      {
        title: 'Piele deshidratată',
        text: 'Opțiuni medicale pentru hidratarea și revitalizarea pielii.',
      },
      {
        title: 'Transpirație excesivă',
        text: 'Evaluarea și tratamentul hiperhidrozei localizate.',
      },
    ],
    cta: 'Solicită o consultație personalizată',
  },
  doctor: {
    eyebrow: 'Expertiză medicală',
    title: 'Frumusețe privită prin anatomie.',
    subtitle: 'Medic specialist în chirurgie orală și maxilo-facială',
    paragraphs: [
      'Abordarea mea în estetica facială pornește de la cunoașterea anatomiei, evaluarea proporțiilor și respectul pentru particularitățile individuale.',
      'Fiecare tratament este planificat în urma unei consultații medicale, cu atenție la indicații, beneficii și riscuri.',
    ],
    link: {
      label: 'Descoperă experiența mea profesională',
      href: paths.about,
    },
  },
  steps: {
    eyebrow: 'Experiența pacientului',
    title: 'De la consultație la îngrijirea de după.',
    items: [
      {
        title: 'Consultația',
        text: 'Discutăm despre ceea ce îți dorești și evaluăm particularitățile anatomice.',
      },
      {
        title: 'Planul personalizat',
        text: 'Stabilim indicațiile medicale, opțiunile de tratament, beneficiile, riscurile și costurile.',
      },
      {
        title: 'Procedura',
        text: 'Tratamentul se realizează conform planului medical stabilit împreună.',
      },
      {
        title: 'Monitorizarea',
        text: 'Primești recomandări postprocedură și, atunci când este indicat, o consultație de control.',
      },
    ],
  },
  reviews: {
    /**
     * Reviews stay hidden until their source and the right to publish them are
     * confirmed (two have no author, three name Facebook without a link).
     */
    confirmed: false,
    eyebrow: 'Experiențele pacienților',
    title: 'Încredere construită în timp.',
    max: 3,
  },
  faq: {
    title: 'Întrebări frecvente',
    intro:
      'Informații utile înainte de programarea unei proceduri de estetică facială.',
    items: [
      {
        question: 'Cum aleg procedura potrivită?',
        answer:
          'În cadrul consultației evaluăm anatomia facială, particularitățile pielii și obiectivele tale, înainte de a stabili indicația medicală.',
      },
      {
        question: 'Cât costă o procedură estetică?',
        answer:
          'Prețurile orientative sunt afișate în secțiunea de proceduri. Costul final depinde de indicația medicală și planul individual de tratament.',
      },
      {
        question: 'Procedurile sunt dureroase?',
        answer:
          'Disconfortul diferă în funcție de procedură și sensibilitatea individuală. Opțiunile de reducere a disconfortului se discută înaintea tratamentului.',
      },
      {
        question: 'Când sunt vizibile rezultatele?',
        answer:
          'Rezultatele și momentul apariției acestora diferă în funcție de procedură, produsul utilizat și răspunsul individual.',
      },
      {
        question: 'Există contraindicații sau riscuri?',
        answer:
          'Da. Fiecare procedură are indicații, contraindicații și riscuri specifice, discutate în cadrul evaluării medicale.',
      },
      {
        question: 'Este necesară o consultație înainte de procedură?',
        answer:
          'Evaluarea medicală este necesară pentru stabilirea indicației și a planului de tratament.',
      },
      {
        question: 'Unde se desfășoară procedurile?',
        answer: `Procedurile estetice se desfășoară la ${brand.addressName}, ${brand.address}, ${brand.city}, cu programare confirmată în prealabil.`,
      },
      {
        question: 'Cum mă pot programa?',
        answer:
          'Poți solicita o programare prin WhatsApp sau telefon, în funcție de disponibilitate.',
      },
    ] as ProcedureFaq[],
  },
  location: {
    eyebrow: 'Locația procedurilor estetice',
    title: 'Consultații în Galați',
    note: 'Consultații și proceduri cu programare.',
    cta: 'Vezi informațiile de contact',
  },
  closing: {
    eyebrow: 'Facial Harmony by Dr. Ana',
    title: 'Frumusețea începe cu o consultație.',
    text: 'Descoperă opțiunile de tratament potrivite particularităților tale, printr-o evaluare medicală personalizată.',
    primary: 'Programează o consultație',
    place: `${doctor.fullName} · Galați, România`,
  },
};

export interface SurgeryService {
  slug: string;
  title: string;
  metaTitle: string;
  metaDescription: string;
  summary: string;
  intro: string;
  items: string[];
  indications: string[];
  consultation: string;
  recovery: string;
  faq: ProcedureFaq[];
}

/**
 * Oral and maxillofacial surgery. No prices: the interventions take place in
 * partner clinics and the cost is set after the consultation.
 */
export const surgery = {
  title: 'Chirurgie orală și',
  titleEm: 'maxilo-facială în Galați',
  intro:
    'Evaluare și tratament chirurgical pentru dinți, maxilare și sinus, cu legătură directă cu medicul tău stomatolog.',
  facts: [
    'Consultație și plan explicat înainte de orice intervenție',
    'Intervenții în clinici partenere din Galați, stabilite la programare',
    'Costul se stabilește după consultație, în funcție de caz',
  ],
  whatsappMessage:
    'Bună ziua! Aș dori o consultație de chirurgie orală și maxilo-facială.',
  dentistsLabel: 'Ești medic stomatolog?',
  collaboration: {
    kicker: 'Pentru medici stomatologi și clinici',
    title: 'Colaborare între specialități',
    text: 'Pentru cabinetele care au nevoie de chirurgie orală și maxilo-facială pentru pacienții lor. Pacientul revine la tine pentru continuarea tratamentului.',
    cta: 'Să discutăm o colaborare',
    steps: [
      {
        title: 'Evaluarea cazului',
        text: 'Consultație de specialitate și stabilirea indicației chirurgicale, după particularitățile fiecărui caz.',
      },
      {
        title: 'Planificarea intervenției',
        text: 'Planul chirurgical se coordonează cu medicul curant, cu etapele de tratament stabilite clar.',
      },
      {
        title: 'Continuitatea tratamentului',
        text: 'Pacientul revine la medicul curant pentru continuarea tratamentului stomatologic, după caz.',
      },
    ],
  },
  howItWorks: [
    {
      title: 'Scrie-ne pe WhatsApp',
      text: 'Stabilim data consultației. Nu evaluez cazuri prin mesaje sau fotografii.',
    },
    {
      title: 'Consultația',
      text: 'Examinare, radiografie panoramică sau CBCT, indicație și plan.',
    },
    {
      title: 'Intervenția și controlul',
      text: 'Instrucțiuni scrise pentru acasă și programare de control.',
    },
  ],
  services: [
    {
      slug: 'extractii',
      title: 'Extracții și chirurgie dento-alveolară',
      metaTitle:
        'Extracții dentare și molari de minte în Galați | Chirurgie orală',
      metaDescription:
        'Extracții dentare simple și complexe, odontectomii (molari de minte incluși), chistectomii și rezecții apicale în Galați, cu medic specialist în chirurgie orală și maxilo-facială.',
      summary:
        'Extracții simple și complexe, molari de minte incluși, chisturi și rezecții apicale.',
      intro:
        'Intervenții pentru dinții care nu mai pot fi păstrați, pentru măselele de minte (molarii de minte) rămase în os și pentru leziunile de la rădăcina dinților. Se fac de obicei cu anestezie locală.',
      items: [
        'Extracții dentare simple și complexe',
        'Odontectomii simple și complexe: scoaterea chirurgicală a dinților rămași în os, inclusiv a măselelor de minte',
        'Chistectomii',
        'Rezecții apicale',
      ],
      indications: [
        'Molar de minte inclus sau parțial erupt, cu inflamații repetate',
        'Dinte sau rădăcină care nu mai poate fi tratată',
        'Chist vizibil pe radiografie',
        'Infecție care persistă la vârful rădăcinii după tratamentul de canal',
      ],
      consultation:
        'Examinez zona, evaluăm împreună radiografia panoramică sau CBCT-ul și îți explic indicația, riscurile și pașii. Dacă te-a trimis medicul tău stomatolog, planul îl stabilim împreună cu el.',
      recovery:
        'Primele zile pot aduce edem și disconfort, diferit de la caz la caz. Primești instrucțiuni scrise pentru acasă și o programare de control.',
      faq: [
        {
          question: 'Am nevoie de radiografie înainte?',
          answer:
            'Da. Pentru majoritatea intervențiilor e nevoie de o radiografie panoramică, iar pentru molarii de minte incluși uneori de un CBCT.',
        },
        {
          question: 'Revin apoi la medicul meu stomatolog?',
          answer:
            'Da. După intervenție îți continui tratamentul la medicul tău, cu care comunic direct.',
        },
      ],
    },
    {
      slug: 'implantologie',
      title: 'Implantologie și chirurgie preimplantară',
      metaTitle: 'Implant dentar, sinus lift și adiție osoasă în Galați',
      metaDescription:
        'Inserare de implanturi dentare, sinus lift intern și extern și augmentări osoase în Galați, planificate pe CBCT împreună cu medicul tău stomatolog.',
      summary:
        'Implanturi dentare, sinus lift intern și extern, augmentări osoase.',
      intro:
        'Înlocuirea dinților lipsă cu implanturi și pregătirea osului atunci când nu este suficient pentru un implant.',
      items: [
        'Inserare de implanturi dentare',
        'Sinus lift intern și extern',
        'Augmentări osoase',
      ],
      indications: [
        'Unul sau mai mulți dinți lipsă',
        'Os insuficient în înălțime sau grosime',
        'Sinus maxilar coborât în zona dinților laterali de sus',
      ],
      consultation:
        'Evaluăm osul pe CBCT și stabilim, împreună cu medicul care va face lucrarea protetică, dacă implantul se poate pune direct sau e nevoie mai întâi de augmentare ori sinus lift.',
      recovery:
        'Implantul are nevoie de o perioadă de vindecare înainte de lucrarea finală. Durata se stabilește individual, după tipul intervenției și calitatea osului.',
      faq: [
        {
          question: 'Cine face coroana pe implant?',
          answer:
            'De obicei medicul tău stomatolog. Eu mă ocup de partea chirurgicală și țin legătura cu el pe tot parcursul.',
        },
        {
          question: 'Când e nevoie de sinus lift?',
          answer:
            'Când între creasta osoasă și sinusul maxilar nu există destul os pentru un implant în zona dinților laterali de sus.',
        },
      ],
    },
    {
      slug: 'patologie-orala',
      title: 'Patologie orală și maxilo-facială',
      metaTitle:
        'Patologie orală și sinuzită maxilară de cauză dentară | Galați',
      metaDescription:
        'Evaluarea și tratamentul chirurgical al patologiei orale și faciale și al sinuzitelor maxilare în Galați, cu medic specialist în chirurgie orală și maxilo-facială.',
      summary:
        'Tratamentul chirurgical al sinuzitelor maxilare și al altor afecțiuni orale și faciale.',
      intro:
        'Evaluarea și tratamentul chirurgical al afecțiunilor care pornesc de la dinți și maxilare și pot ajunge la sinus sau la țesuturile feței.',
      items: [
        'Tratamentul chirurgical al sinuzitelor maxilare',
        'Evaluarea și tratamentul chirurgical al patologiei orale și faciale',
      ],
      indications: [
        'Sinuzită maxilară legată de un dinte sau de o intervenție dentară',
        'Leziune a mucoasei bucale care nu se vindecă',
        'Edem sau formațiune la nivelul maxilarelor',
      ],
      consultation:
        'Stabilim cauza pe baza examinării și a imagisticii. Unele cazuri cer investigații suplimentare sau colaborarea cu alte specialități, de exemplu ORL.',
      recovery:
        'Recuperarea depinde de tipul intervenției. Îți explic dinainte ce urmează și rămânem în legătură la controalele post-operatorii.',
      faq: [
        {
          question: 'Pot veni fără trimitere?',
          answer:
            'Da. Poți cere direct o consultație, iar dacă ai un medic stomatolog curant, îl implicăm în plan.',
        },
      ],
    },
  ] satisfies SurgeryService[],
};

/** Id of the collaboration section on the about page, target of its hero button. */
export const aboutCollaborationId = 'colaborari-medicale';

/** Prepared WhatsApp message for dentists and clinics (about page, surgery hub). */
const medicalCollaborationWhatsapp =
  'Bună ziua! Sunt interesat(ă) de o posibilă colaborare profesională în domeniul chirurgiei orale și maxilo-faciale. Aș dori să discutăm mai multe detalii.';

export const aboutPage = {
  metaTitle: 'Dr. Ana Gavrilița | Medic Specialist Chirurgie OMF Galați',
  metaDescription:
    'Descoperă experiența Dr. Ana Gavrilița, medic specialist în chirurgie orală și maxilo-facială în Galați. Implantologie, estetică facială și colaborări medicale.',
  headerCta: 'Programează o consultație',
  bookingWhatsapp,
  hero: {
    eyebrow: 'Experiență · Precizie · Dedicare',
    subtitle: 'Medic specialist în chirurgie orală și maxilo-facială',
    tagline: 'Medicina începe cu înțelegerea pacientului.',
    paragraphs: [
      'Experiența mea clinică și chirurgicală s-a format în spitalele universitare din Chișinău, Galați și Iași, precum și în practica privată de chirurgie orală și implantologie.',
      'Activitatea mea îmbină expertiza chirurgicală cu estetica facială medicală, având la bază cunoașterea anatomiei, precizia și respectul pentru particularitățile fiecărui pacient.',
      'Cred într-o medicină practicată cu responsabilitate, comunicare deschisă și colaborare interdisciplinară.',
    ],
    primary: { label: 'Programează o consultație', whatsapp: bookingWhatsapp },
    secondary: {
      label: 'Colaborări medicale',
      href: `${paths.about}#${aboutCollaborationId}`,
    },
  },
  experience: {
    eyebrow: 'Parcurs profesional',
    title: 'Formare și experiență',
    intro:
      'Experiență medicală construită în mediul universitar și în practica clinică, cu accent pe chirurgie orală, implantologie și chirurgie maxilo-facială.',
    items: [
      {
        place: 'Chișinău',
        text: 'Formare și experiență medicală în mediul universitar.',
      },
      { place: 'Galați', text: 'Experiență clinică și chirurgicală.' },
      { place: 'Iași', text: 'Experiență în mediul medical universitar.' },
      {
        place: 'Practică medicală privată',
        text: 'Chirurgie orală și implantologie.',
      },
      {
        place: 'Facial Harmony by Dr. Ana',
        text: 'Activitate dedicată esteticii faciale medicale și tratamentelor personalizate.',
      },
    ],
  },
  expertise: {
    title: 'Domenii de expertiză',
    areas: [
      {
        tone: 'slate',
        title: 'Chirurgie orală și maxilo-facială',
        text: 'Evaluarea și tratamentul afecțiunilor orale și maxilo-faciale, printr-o abordare bazată pe precizie chirurgicală și planificare individualizată.',
        items: [
          'Chirurgie dento-alveolară',
          'Implantologie',
          'Chirurgie preimplantară',
          'Patologie orală și maxilo-facială',
          'Gestionarea cazurilor chirurgicale complexe',
        ],
        link: {
          label: 'Descoperă serviciile chirurgicale',
          href: paths.surgery,
        },
      },
      {
        tone: 'beige',
        title: 'Estetică facială medicală',
        text: 'Tratamente estetice bazate pe cunoașterea anatomiei faciale, echilibru și respect pentru naturalețea fiecărui chip.',
        items: [
          'Armonizare facială',
          'Tratamente injectabile',
          'Remodelare facială',
          'Biostimulare și biorevitalizare',
          'Planificarea individualizată a tratamentelor',
        ],
        link: {
          label: 'Descoperă procedurile estetice',
          href: paths.aesthetics,
        },
      },
    ] as {
      tone: DirectionTone;
      title: string;
      text: string;
      items: string[];
      link: HomeLink;
    }[],
  },
  principles: {
    eyebrow: 'Abordarea mea',
    title: 'Principiile care îmi definesc practica',
    items: [
      {
        title: 'Respect pentru anatomie',
        text: 'Fiecare decizie medicală pornește de la înțelegerea anatomiei și a particularităților individuale.',
      },
      {
        title: 'Precizie medicală',
        text: 'Evaluare atentă, planificare riguroasă și responsabilitate în fiecare etapă a tratamentului.',
      },
      {
        title: 'Comunicare și transparență',
        text: 'Pacientul trebuie să înțeleagă opțiunile, beneficiile și riscurile tratamentului propus.',
      },
      {
        title: 'Colaborare interdisciplinară',
        text: 'Cooperarea dintre specialiști pentru un plan de tratament coerent și continuitatea îngrijirii.',
      },
    ],
  },
  collaboration: {
    eyebrow: 'Parteneriate medicale',
    title: 'Expertiză chirurgicală pentru practica dumneavoastră.',
    paragraphs: [
      'Sunt deschisă colaborărilor cu medici stomatologi și clinici medicale care au nevoie de expertiză specializată în chirurgie orală și maxilo-facială.',
      'Îmi propun să construiesc parteneriate profesionale bazate pe comunicare, responsabilitate medicală și continuitatea tratamentului pacientului.',
    ],
    listTitle: 'Direcții de colaborare',
    items: [
      'Evaluarea cazurilor chirurgicale complexe.',
      'Chirurgie orală și implantologie.',
      'Chirurgie preimplantară.',
      'Planificarea interdisciplinară a tratamentelor.',
      'Comunicarea profesională între medici.',
      'Continuitatea îngrijirii pacientului.',
    ],
    link: {
      label: 'Discută o colaborare medicală',
      whatsapp: medicalCollaborationWhatsapp,
      audience: 'partner' as const,
    },
  },
  closing: {
    title: 'Încrederea începe cu o consultație.',
    text: 'Pentru consultații de specialitate, tratamente personalizate sau colaborări profesionale, te invit să discutăm.',
    primary: { label: 'Programează o consultație', whatsapp: bookingWhatsapp },
    secondary: {
      label: 'Discută o colaborare',
      whatsapp: medicalCollaborationWhatsapp,
      audience: 'partner' as const,
    },
    place: 'Galați, România',
  },
};

/** Id of the collaboration section on the surgery hub (target of its hero button). */
export const surgeryCollaborationId = 'colaborari-medicale';

/** Content of the surgery hub page only; service pages keep using `surgery`. */
export const surgeryHub = {
  metaTitle: 'Chirurgie Orală și Maxilo-Facială Galați | Dr. Ana Gavrilița',
  metaDescription:
    'Dr. Ana Gavrilița, medic specialist în chirurgie orală și maxilo-facială în Galați. Extracții complexe, implantologie și colaborări medicale.',
  headerCta: 'Programează o consultație',
  hero: {
    eyebrow: `${doctor.fullName} · Medic specialist`,
    title: 'Chirurgie orală și',
    titleEm: 'maxilo-facială în Galați',
    intro:
      'De la extracții dentare la intervenții chirurgicale complexe. Evaluare de specialitate, planificare individualizată și colaborare cu medicul tău stomatolog.',
    primary: 'Programează o consultație',
    secondary: 'Colaborări medicale',
    facts: [
      'Consultație de specialitate și plan de tratament individualizat.',
      'Intervenții chirurgicale în clinici partenere.',
      'Comunicare și continuitate pe parcursul tratamentului.',
    ],
  },
  services: {
    title: 'Servicii de chirurgie orală și maxilo-facială',
    intro:
      'Evaluare și tratament chirurgical adaptat particularităților fiecărui caz.',
    cta: 'Descoperă intervențiile',
    cards: [
      {
        slug: 'extractii',
        title: 'Chirurgie dento-alveolară',
        items: [
          'Extracții dentare simple și complexe.',
          'Extracția molarilor de minte incluși.',
          'Odontectomii simple și complexe.',
          'Chistectomii.',
          'Rezecții apicale.',
        ],
      },
      {
        slug: 'implantologie',
        title: 'Implantologie și chirurgie preimplantară',
        items: [
          'Inserare de implanturi dentare.',
          'Sinus lift intern și extern.',
          'Augmentări osoase.',
        ],
      },
      {
        slug: 'patologie-orala',
        title: 'Patologie orală și maxilo-facială',
        items: [
          'Tratamentul chirurgical al sinuzitelor maxilare, atunci când este indicat.',
          'Evaluarea patologiei orale și maxilo-faciale.',
          'Tratamentul chirurgical al afecțiunilor diagnosticate, în limita serviciilor disponibile.',
        ],
      },
    ],
  },
  needs: {
    eyebrow: 'Informații pentru pacienți',
    title: 'Când ai nevoie de o consultație de chirurgie OMF?',
    items: [
      {
        title: 'Molari de minte',
        text: 'Durere, inflamație sau dificultăți asociate erupției măselelor de minte.',
      },
      {
        title: 'Extracții dentare complexe',
        text: 'Dinți incluși, rădăcini restante sau extracții care necesită evaluare chirurgicală.',
      },
      {
        title: 'Implanturi dentare',
        text: 'Evaluarea posibilității de implantare și a necesității reconstrucției osoase.',
      },
      {
        title: 'Afecțiuni orale și maxilo-faciale',
        text: 'Leziuni, formațiuni sau modificări la nivelul cavității orale și maxilarelor.',
      },
      {
        title: 'Afecțiuni ale sinusului maxilar',
        text: 'Probleme sinusale pentru care medicul recomandă o evaluare chirurgicală OMF.',
      },
      {
        title: 'Recomandare de la medicul stomatolog',
        text: 'Evaluarea unui caz care necesită tratament chirurgical de specialitate.',
      },
    ],
    cta: 'Solicită o consultație de specialitate',
  },
  /** Caption of the hero photo. */
  doctor: {
    subtitle: 'Medic specialist în chirurgie orală și maxilo-facială',
    link: {
      label: 'Descoperă experiența mea profesională',
      href: paths.about,
    },
  },
  collaboration: {
    eyebrow: 'Pentru medici stomatologi și clinici',
    title: 'Expertiză chirurgicală pentru practica dumneavoastră.',
    paragraphs: [
      'Colaborări profesionale în chirurgie orală și maxilo-facială, dedicate cabinetelor stomatologice și clinicilor care doresc să ofere pacienților acces la tratamente chirurgicale de specialitate.',
      'Parteneriate bazate pe comunicare profesională, planificare interdisciplinară și respectarea relației dintre medicul curant și pacient.',
    ],
    benefitsTitle: 'Beneficiile colaborării',
    benefits: [
      {
        title: 'Suport chirurgical specializat',
        text: 'Evaluarea și gestionarea cazurilor care necesită intervenții chirurgicale de specialitate.',
      },
      {
        title: 'Planificare interdisciplinară',
        text: 'Coordonarea etapelor chirurgicale cu planul de tratament al medicului curant.',
      },
      {
        title: 'Flexibilitate în colaborare',
        text: 'Discutarea unui model de colaborare adaptat nevoilor și infrastructurii clinicii partenere.',
      },
      {
        title: 'Continuitatea tratamentului',
        text: 'Pacientul revine la medicul curant pentru continuarea tratamentului stomatologic, după caz.',
      },
    ],
    /**
     * Collaboration models, shown only once Dr. Ana confirms they are offered
     * (set `modelsConfirmed` to true).
     */
    modelsConfirmed: false,
    modelsTitle: 'Modele de colaborare',
    models: [
      {
        title: 'Trimitere de pacienți',
        text: 'Evaluarea și tratamentul chirurgical al pacienților îndrumați de medicul stomatolog curant.',
      },
      {
        title: 'Colaborare periodică',
        text: 'Intervenții chirurgicale în cadrul clinicii partenere, conform unui program stabilit de comun acord și în condițiile autorizărilor necesare.',
      },
      {
        title: 'Colaborare pentru cazuri complexe',
        text: 'Planificare interdisciplinară și coordonarea etapelor chirurgicale în cadrul unui tratament multidisciplinar.',
      },
    ],
    primary: 'Discută o colaborare medicală',
    secondary: 'Contact prin e-mail',
    whatsapp: medicalCollaborationWhatsapp,
    note: 'Te rog să nu trimiți date medicale identificabile ale pacienților prin e-mail sau WhatsApp; le discutăm în cadrul consultației.',
  },
  steps: {
    title: 'De la consultație la recuperare',
    items: [
      {
        title: 'Programarea',
        text: 'Contactează-mă prin WhatsApp sau telefon pentru a stabili o consultație de specialitate. Evaluarea medicală se realizează în cadrul consultației.',
      },
      {
        title: 'Evaluarea medicală',
        text: 'Examinare clinică și analiza investigațiilor imagistice, atunci când acestea sunt necesare.',
      },
      {
        title: 'Planificarea tratamentului',
        text: 'Discutăm opțiunile terapeutice, etapele intervenției, riscurile și costurile estimate.',
      },
      {
        title: 'Intervenția chirurgicală',
        text: 'Tratamentul se desfășoară în locația medicală stabilită în funcție de particularitățile cazului.',
      },
      {
        title: 'Recuperare și monitorizare',
        text: 'Recomandări postoperatorii, consultații de control și coordonare cu medicul curant, atunci când este necesar.',
      },
    ],
  },
  faq: {
    title: 'Întrebări frecvente',
    intro:
      'Informații utile înainte de programarea unei consultații de chirurgie orală și maxilo-facială.',
    items: [
      {
        question: 'Am nevoie de o trimitere de la medicul stomatolog?',
        answer:
          'Pentru consultațiile private poți solicita direct o programare. Dacă ai fost îndrumat de medicul stomatolog, informațiile și investigațiile existente pot fi utile pentru evaluare.',
      },
      {
        question: 'Ce investigații sunt necesare?',
        answer:
          'În funcție de particularitățile cazului, medicul poate recomanda o radiografie panoramică, CBCT sau alte investigații necesare planificării tratamentului.',
      },
      {
        question: 'Cât costă o intervenție chirurgicală?',
        answer:
          'Costul depinde de complexitatea cazului și de tratamentul indicat. Acesta se discută după evaluarea medicală și înainte de intervenție.',
      },
      {
        question: 'Unde se desfășoară intervențiile chirurgicale?',
        answer:
          'Intervențiile se desfășoară în clinici partenere. Locația este comunicată în funcție de tratamentul planificat și disponibilitatea unității medicale.',
      },
      {
        question:
          'Pot beneficia de tratament dacă am deja un medic stomatolog?',
        answer:
          'Da. Tratamentul chirurgical poate fi coordonat cu medicul stomatolog curant, pentru continuitatea planului de tratament.',
      },
      {
        question: 'Cum pot propune o colaborare medicală?',
        answer:
          'Poți transmite o solicitare prin WhatsApp sau e-mail pentru a discuta particularitățile unei posibile colaborări profesionale.',
      },
    ] as ProcedureFaq[],
  },
  closing: {
    eyebrow: 'Chirurgie orală și maxilo-facială',
    title: 'Fiecare tratament începe cu o evaluare.',
    text: 'Ai nevoie de o consultație chirurgicală sau cauți un partener medical pentru clinica ta?',
    primary: 'Programează o consultație',
    secondary: 'Discută o colaborare',
    instagram: 'Urmărește activitatea chirurgicală pe Instagram',
    place: `${doctor.fullName} · Galați, România`,
  },
};

/** The page for dentists and clinics (/colaborari-medicale), addressed with "dumneavoastră". */
export const collaborationsPage = {
  metaTitle:
    'Colaborări în chirurgie orală și maxilo-facială, Galați | Dr. Ana Gavrilița',
  metaDescription:
    'Colaborări chirurgicale pentru medici stomatologi și clinici: planificarea etapei chirurgicale și continuarea tratamentului la medicul curant.',
  headerCta: 'Propuneți o colaborare',
  /** Link to this page from the other pages' collaboration sections. */
  moreLink: {
    label: 'Pagina pentru medici și clinici',
    href: paths.collaborations,
  },
  hero: {
    eyebrow: `${doctor.fullName} · Pentru medici stomatologi și clinici`,
    title: 'Colaborări chirurgicale',
    titleEm: 'pentru medici stomatologi și clinici',
    intro:
      'Colaborez cu medici stomatologi și clinici pentru planificarea și realizarea etapei chirurgicale din tratamentul pacienților lor. Stabilim împreună obiectivele, etapele intervenției și modul în care pacientul își continuă tratamentul în cabinetul dumneavoastră.',
    primary: 'Propuneți o colaborare',
    email: 'Scrieți-mi pe e-mail',
    phoneLabel: 'Telefon',
  },
  whatsapp:
    'Bună ziua! Reprezint un cabinet sau o clinică și aș dori să discutăm o posibilă colaborare în chirurgie orală și maxilo-facială.',
  privacyNote:
    'Vă rog să nu trimiteți date sau imagini identificabile ale pacienților prin e-mail sau WhatsApp.',
  services: {
    title: 'Intervenții chirurgicale',
    intro: 'Detaliile fiecărei intervenții sunt pe pagina ei.',
    cta: 'Detalii',
  },
  about: {
    title: 'Despre medic',
    text: doctor.training,
    link: { label: 'Experiența profesională', href: paths.about },
  },
};

export const contactPage = {
  metaTitle: 'Contact și Programări | Facial Harmony Clinic by Dr. Ana Galați',
  metaDescription:
    'Programează o consultație cu Dr. Ana Gavrilița în Galați. Estetică facială, chirurgie maxilo-facială și colaborări medicale. Contact prin WhatsApp sau telefon.',
  headerCta: 'Programează o consultație',
  hero: {
    eyebrow: `${brand.fullName} · ${brand.city}`,
    title: 'Programări și contact',
    tagline: 'Primul pas este o conversație.',
    intro:
      'Pentru consultații de estetică facială, chirurgie orală și maxilo-facială sau colaborări profesionale, alege direcția care te interesează și contactează-ne.',
    call: 'Sună acum',
    write: 'Scrie pe WhatsApp',
    whatsapp: bookingWhatsapp,
  },
  aesthetics: {
    eyebrow: 'Pentru pacienți',
    title: 'Estetică facială',
    text: 'Consultații și tratamente estetice medicale, adaptate particularităților tale.',
    locationLabel: 'Locație',
    mapLabel: 'Vezi locația pe hartă',
    cta: 'Programează o consultație',
    /** Same prepared message as the aesthetics page. */
    whatsapp: aesthetics.whatsappMessage,
  },
  surgery: {
    eyebrow: 'Pentru pacienți',
    title: 'Chirurgie orală și maxilo-facială',
    text: 'Consultații de specialitate, chirurgie orală, implantologie și evaluarea cazurilor complexe.',
    locationLabel: 'Locație',
    location: 'Clinici partenere din Galați.',
    locationNote:
      'Locația se confirmă la programare, în funcție de particularitățile cazului.',
    cta: 'Programează o consultație',
    whatsapp:
      'Bună ziua! Doresc să programez o consultație de chirurgie orală și maxilo-facială. Îmi puteți comunica disponibilitatea dumneavoastră?',
  },
  professional: {
    eyebrow: 'Pentru profesioniști',
    title: 'Colaborări medicale',
    text: 'Parteneriate cu medici stomatologi, cabinete și clinici medicale pentru chirurgie orală și maxilo-facială.',
    contactLabel: 'Contact profesional',
    cta: 'Discută o colaborare',
    whatsapp: medicalCollaborationWhatsapp,
    note: 'Te rog să nu trimiți date medicale identificabile ale pacienților prin acest canal.',
  },
  general: {
    title: 'Suntem aici pentru tine.',
    text: 'Pentru programări, informații suplimentare și solicitări profesionale.',
    phoneLabel: 'Telefon',
    emailLabel: 'E-mail',
    scheduleLabel: 'Program',
    schedule: 'Consultații cu programare prealabilă.',
    socialLabel: 'Social media',
  },
  steps: {
    title: 'Trei pași către consultația ta.',
    items: [
      {
        title: 'Alege specializarea',
        text: 'Estetică facială sau chirurgie orală și maxilo-facială.',
      },
      {
        title: 'Contactează-ne',
        text: 'Trimite un mesaj pe WhatsApp sau contactează-ne telefonic.',
      },
      {
        title: 'Confirmă programarea',
        text: 'Stabilim împreună data, ora și locația consultației.',
      },
    ],
    note: 'Programarea este confirmată după stabilirea datei și orei. Evaluarea medicală și indicația de tratament se stabilesc în cadrul consultației.',
    emergency:
      'Acest canal este destinat programărilor și informațiilor generale. Pentru urgențe medicale care pun viața în pericol, apelează 112.',
  },
};

export const procedures: Procedure[] = [
  {
    slug: 'toxina-botulinica',
    priceUnit: '1 zonă',
    title: 'Toxină botulinică',
    description:
      'Botox pentru ridurile de expresie de pe frunte, dintre sprâncene și din jurul ochilor, cu păstrarea expresivității naturale a feței.',
    metaTitle: 'Botox Galați — toxină botulinică pentru riduri | Dr. Ana',
    metaDescription:
      'Botox în Galați: tratament cu toxină botulinică pentru ridurile de expresie (frunte, glabelă, „laba gâștei”), după evaluare medicală.',
    alternateNames: [
      'Botox',
      'Toxina botulinica',
      'Tratament riduri de expresie',
    ],
    intro:
      'Tratamentul cu toxină botulinică, cunoscut popular drept „botox”, este personalizat după dinamica musculară a feței, fără aplicarea unei scheme standard pentru fiecare pacient.',
    details: [
      'Evaluăm expresivitatea feței, dinamica musculară și zonele care te deranjează.',
      'Tratamentul poate viza zona frunții, glabela și ridurile perioculare.',
      'Procedura este minim invazivă și durează, de regulă, 15–20 de minute.',
      'Controlul la 14 zile este inclus atunci când este indicat medical.',
    ],
    faq: [
      {
        question: 'Unde pot face un tratament cu toxină botulinică în Galați?',
        answer: `Consultația și tratamentul au loc la ${brand.addressName}, ${brand.address}, ${brand.city}, cu ${doctor.fullName}, medic specialist în chirurgie orală și maxilo-facială. Tratamentul se face doar după o evaluare medicală și cu programare confirmată în prealabil.`,
      },
      {
        question: 'Ce se întâmplă la consultație?',
        answer:
          'Evaluăm expresivitatea feței, mișcarea mușchilor și zonele care te deranjează, apoi discutăm istoricul medical, medicamentele pe care le iei și eventualele contraindicații. Dacă tratamentul nu este potrivit pentru tine, îți spunem de la început.',
      },
      {
        question: 'Ce zone pot fi tratate cu toxină botulinică?',
        answer:
          'Tratamentul prezentat pe această pagină vizează fruntea, zona dintre sprâncene (glabela) și ridurile din jurul ochilor („laba gâștei”). Pentru transpirația excesivă la axile există un tratament separat.',
      },
      {
        question: 'Îmi voi păstra expresivitatea după tratament?',
        answer:
          'Scopul este atenuarea ridurilor de expresie, nu dispariția mimicii. Doza și punctele de injectare se stabilesc după dinamica mușchilor tăi, nu după o schemă standard.',
      },
      {
        question: 'Cine nu ar trebui să facă tratamentul cu toxină botulinică?',
        answer:
          'Tratamentul nu se face în timpul sarcinii sau al alăptării, dacă există o infecție în zona tratată sau în cazul unor boli neuromusculare. Lista completă a contraindicațiilor se discută la consultație, pentru fiecare pacient.',
      },
      {
        question: 'Ce trebuie să evit după tratament?',
        answer:
          'În primele ore nu masa zonele tratate și nu sta întins. În primele zile evită efortul fizic intens, sauna și căldura excesivă. Primești recomandările în scris după procedură.',
      },
      {
        question: 'De ce este important controlul la 14 zile?',
        answer:
          'Efectul este complet în aproximativ două săptămâni, așa că la control se vede rezultatul real. Controlul este inclus atunci când este indicat medical.',
      },
      {
        question: 'Botox și toxină botulinică sunt același lucru?',
        answer:
          '„Botox” este numele comercial cel mai cunoscut al toxinei botulinice de tip A și a ajuns să fie folosit pentru orice tratament de acest fel. Produsul potrivit pentru tine se stabilește la consultație.',
      },
      {
        question: 'Cât durează efectul tratamentului cu botox?',
        answer:
          'Efectul începe să se vadă după câteva zile, este complet în aproximativ două săptămâni și durează, de regulă, 3–6 luni, în funcție de zona tratată și de fiecare persoană.',
      },
      {
        question: 'Doare tratamentul cu toxină botulinică?',
        answer:
          'Se folosesc ace foarte fine, iar disconfortul este minim și de scurtă durată. Te poți întoarce la activitățile obișnuite în aceeași zi, cu câteva recomandări simple pentru primele ore.',
      },
      {
        question: 'Cât costă botox în Galați?',
        answer:
          'Prețul pornește de la 800 lei pentru o zonă, 1.200 lei pentru două zone și 1.500 lei pentru trei zone. Consultația inițială este gratuită.',
      },
    ],
    pricing: [
      {
        label: '1 zonă',
        value: '800 lei',
      },
      {
        label: '2 zone',
        value: '1.200 lei',
      },
      {
        label: '3 zone',
        value: '1.500 lei',
      },
    ],
  },
  {
    slug: 'augmentarea-buzelor',
    priceUnit: '0,5 ml',
    title: 'Augmentarea buzelor',
    description:
      'Contur, hidratare și volum armonios, adaptate proporțiilor feței pentru un rezultat natural.',
    metaTitle: 'Augmentarea buzelor cu acid hialuronic în Galați | Dr. Ana',
    metaDescription:
      'Augmentarea buzelor cu acid hialuronic în Galați (RESTYLANE): contur, hidratare și volum adaptate proporțiilor feței, după evaluare medicală.',
    product: 'Acid hialuronic RESTYLANE',
    alternateNames: ['Acid hialuronic buze', 'Filler buze', 'Mărirea buzelor'],
    intro:
      'Augmentarea buzelor cu acid hialuronic RESTYLANE urmărește echilibrul facial și păstrarea expresivității, nu un model impus.',
    details: [
      'Discutăm ce îți dorești, ce te deranjează și stabilim împreună un plan potrivit anatomiei buzelor tale.',
      'Produsul RESTYLANE și volumul administrat sunt alese individual, în funcție de rezultat și indicația medicală.',
      'Procedura se realizează cu anestezie locală sau topică, pentru un confort cât mai bun.',
      'Edemul este temporar, iar controlul și recomandările post-procedură sunt oferite individual.',
    ],
    pricing: [
      {
        label: 'Contur și hidratare buze — 0,5 ml',
        value: '1.200 lei',
      },
      {
        label: 'Augmentare buze — 1 ml',
        value: '1.500 lei',
      },
    ],
    faq: [
      {
        question:
          'Unde pot face augmentare de buze cu acid hialuronic în Galați?',
        answer: `Procedura se face la ${brand.addressName}, ${brand.address}, ${brand.city}, de către ${doctor.fullName}, medic specialist în chirurgie orală și maxilo-facială. Programarea se confirmă în prealabil, prin WhatsApp sau telefon.`,
      },
      {
        question: 'Cât costă augmentarea buzelor cu acid hialuronic în Galați?',
        answer:
          'Conturul și hidratarea buzelor cu 0,5 ml acid hialuronic costă 1.200 lei, iar augmentarea cu 1 ml costă 1.500 lei. Prețurile sunt orientative și depind de planul stabilit la consultație. Consultația inițială este gratuită.',
      },
      {
        question: 'Ce este acidul hialuronic folosit la buze?',
        answer:
          'Acidul hialuronic este o substanță prezentă în mod natural în piele, care ajută la reținerea apei. Pentru buze se folosește un gel injectabil cu acid hialuronic, RESTYLANE, ales după rezultatul dorit: contur, hidratare sau volum. Organismul îl resoarbe treptat.',
      },
      {
        question: 'Se folosește acidul hialuronic și în alte tratamente?',
        answer:
          'Da. Pe lângă buze, acidul hialuronic face parte din skin boosterele folosite la mezoterapie (CELLBOOSTER® Glow) și la biorevitalizare (CELLBOOSTER® Lift), pentru hidratarea pielii. Fiecare tratament are pagina lui, cu detalii și prețuri.',
      },
      {
        question:
          'Care este diferența dintre acidul hialuronic și toxina botulinică?',
        answer:
          'Acidul hialuronic adaugă hidratare și volum, de exemplu la buze. Toxina botulinică relaxează temporar mușchii care formează ridurile de expresie. Sunt tratamente diferite, iar la consultație stabilim care este potrivit pentru tine.',
      },
      {
        question: 'Se poate dizolva acidul hialuronic dacă este nevoie?',
        answer:
          'Da. Dacă este nevoie, acidul hialuronic poate fi dizolvat cu o enzimă numită hialuronidază, administrată de medic. Situațiile în care se face acest lucru se discută la consultație.',
      },
      {
        question: 'Cum decurge prima consultație?',
        answer:
          'Discutăm ce îți dorești și ce te deranjează, evaluăm forma buzelor, profilul și proporțiile feței și trecem prin istoricul medical, contraindicații și riscuri. Dacă procedura este potrivită, stabilim împreună produsul și cantitatea.',
      },
      {
        question: 'Cum se alege cantitatea: 0,5 ml sau 1 ml?',
        answer:
          '0,5 ml se folosește, de regulă, pentru contur și hidratare, iar 1 ml pentru un volum mai vizibil. Cantitatea se alege la consultație, după forma buzelor și rezultatul dorit, nu după un număr stabilit dinainte.',
      },
      {
        question: 'Doare augmentarea buzelor?',
        answer:
          'Procedura se face cu anestezie locală sau topică, pentru ca disconfortul să fie cât mai mic.',
      },
      {
        question: 'Ce riscuri are augmentarea buzelor?',
        answer:
          'Cele mai des întâlnite sunt edemul și vânătăile, care sunt temporare. Riscurile mai rare, contraindicațiile și ce faci dacă observi o reacție neobișnuită se discută la consultație, înainte de procedură.',
      },
      {
        question: 'Cât durează rezultatul augmentării buzelor?',
        answer:
          'Acidul hialuronic se resoarbe treptat, iar rezultatul durează, de regulă, între 6 și 12 luni, în funcție de produs, de cantitate și de metabolismul fiecărei persoane.',
      },
      {
        question: 'Cât timp durează edemul buzelor după procedură?',
        answer:
          'Edemul și eventualele vânătăi sunt temporare și se reduc, de obicei, în câteva zile. Forma finală se apreciază după aproximativ două săptămâni.',
      },
      {
        question: 'Rezultatul arată natural?',
        answer:
          'Planul pornește de la proporțiile feței tale. Scopul este un contur și o hidratare armonioase, nu un volum exagerat.',
      },
    ],
  },
  {
    slug: 'sculptra',
    priceUnit: '1 fiolă',
    nameInSentence: 'Sculptra',
    title: 'Sculptra — stimularea colagenului',
    description:
      'Stimularea producției proprii de colagen, pentru corectarea progresivă a pierderii de volum și îmbunătățirea aspectului pielii.',
    metaTitle: 'Sculptra în Galați | Facial Harmony Clinic by Dr. Ana',
    metaDescription:
      'Tratament Sculptra în Galați, cu acid poli-L-lactic, pentru stimularea colagenului și corectarea progresivă a pierderii de volum facial.',
    product: 'Sculptra® — acid poli-L-lactic (PLLA)',
    intro:
      'Sculptra® este un tratament injectabil pe bază de acid poli-L-lactic, care stimulează producția proprie de colagen. Tratamentul urmărește corectarea progresivă a pierderii de volum și îmbunătățirea aspectului pielii, printr-un plan adaptat anatomiei și nevoilor tale.',
    details: [
      'Începem cu o consultație pentru evaluarea feței, discutarea istoricului medical și stabilirea indicației de tratament.',
      'Rezultatele se dezvoltă treptat, pe parcursul săptămânilor și lunilor; aspectul imediat după injectare nu reprezintă rezultatul final.',
      'Numărul de ședințe și cantitatea de produs se stabilesc individual, în funcție de zonele tratate și răspunsul la tratament.',
      'Rezultatele pot persista până la aproximativ 2 ani, cu variații de la o persoană la alta.',
      'Pot apărea edem, vânătăi, sensibilitate sau noduli; riscurile, contraindicațiile și recomandările post-procedură sunt discutate la consultație.',
    ],
    pricing: [
      {
        label: 'Tratament Sculptra® - 1 fiolă',
        value: '3.000 lei',
      },
    ],
    faq: [
      {
        question: 'Prin ce diferă Sculptra de acidul hialuronic?',
        answer:
          'Acidul hialuronic adaugă volum imediat. Sculptra stimulează producția proprie de colagen, așa că rezultatul apare treptat și poate dura mai mult.',
      },
      {
        question: 'Câte ședințe de Sculptra sunt necesare?',
        answer:
          'Numărul de ședințe și de fiole se stabilește individual, după evaluarea feței și răspunsul la tratament.',
      },
    ],
  },
  {
    slug: 'remodelare-faciala',
    priceUnit: '1 ședință',
    title: 'Remodelare și conturare facială',
    description:
      'Remodelare și conturare facială pentru bărbia dublă, cu beneficii pentru fermitatea, hidratarea și aspectul pielii.',
    metaTitle:
      'Remodelare facială în Galați | Facial Harmony Clinic by Dr. Ana',
    metaDescription:
      'Remodelare și conturare facială pentru bărbia dublă cu CELLBOOSTER Shape, în Galați, printr-un protocol personalizat.',
    product: 'Suisselle CELLBOOSTER® Shape',
    intro:
      'Tratamentul cu Suisselle CELLBOOSTER® Shape este destinat remodelării și conturării zonei faciale, în special pentru bărbia dublă, contribuind la îmbunătățirea fermității, hidratării și aspectului pielii.',
    details: [
      'Începem cu o consultație pentru evaluarea zonei și stabilirea protocolului potrivit.',
      'Tratamentul poate fi recomandat pentru zona bărbiei duble și alte zone care necesită remodelare și conturare.',
      'CELLBOOSTER® Shape are o acțiune complexă, nu doar lipolitică, contribuind la hidratarea și fermitatea pielii.',
      'Pentru rezultate progresive, cura intensivă poate include 3 ședințe la interval de 2–3 săptămâni.',
      'Consultația și controlul la 14 zile sunt incluse.',
    ],
    pricing: [
      {
        label: 'CELLBOOSTER® Shape — 1 flacon',
        value: '690 lei / ședință',
      },
      {
        label: 'Pachet 3 ședințe — 1 flacon / ședință',
        value: '1.690 lei',
      },
    ],
    faq: [
      {
        question: 'Câte ședințe sunt necesare pentru bărbia dublă?',
        answer:
          'Cura intensivă include, de regulă, 3 ședințe la interval de 2–3 săptămâni. Numărul exact se stabilește la consultație.',
      },
      {
        question: 'Este nevoie de recuperare după ședință?',
        answer:
          'Pot apărea edem ușor sau sensibilitate locală, care trec de obicei în câteva zile. Activitățile obișnuite pot fi reluate rapid.',
      },
    ],
  },
  {
    slug: 'mezoterapie',
    priceUnit: 'față',
    title: 'Mezoterapie facială',
    description:
      'Hidratarea și revitalizarea pielii printr-un tratament injectabil personalizat, pentru un aspect mai luminos și uniform.',
    metaTitle:
      'Mezoterapie facială în Galați | Facial Harmony Clinic by Dr. Ana',
    metaDescription:
      'Mezoterapie facială în Galați cu Suisselle CELLBOOSTER® Glow, pentru hidratare, luminozitate și revitalizarea pielii.',
    product: 'Suisselle CELLBOOSTER® Glow',
    intro:
      'Mezoterapia facială cu Suisselle CELLBOOSTER® Glow este un tratament injectabil dedicat hidratării, luminozității și îmbunătățirii aspectului general al pielii.',
    details: [
      'Începem cu o consultație în care evaluăm nevoile pielii și stabilim planul potrivit pentru tine.',
      'Tratamentul utilizează Suisselle CELLBOOSTER® Glow, un skin booster cu acid hialuronic, aminoacizi, vitamine și oligoelemente.',
      'O ședință durează aproximativ 30 de minute, iar roșeața ușoară de după tratament este de obicei trecătoare.',
      'Pentru rezultate progresive, protocolul poate include mai multe ședințe, stabilite individual.',
    ],
    pricing: [
      {
        label: 'Mezoterapie facială — CELLBOOSTER® Glow, față',
        value: '800 lei',
      },
      {
        label: 'Mezoterapie facială — CELLBOOSTER® Glow, față și gât',
        value: '1.200 lei',
      },
    ],
    faq: [
      {
        question: 'Ce diferență este între mezoterapie și biorevitalizare?',
        answer:
          'Ambele hidratează pielea din interior. Mezoterapia cu CELLBOOSTER® Glow vizează mai ales luminozitatea și tenul tern, iar biorevitalizarea cu CELLBOOSTER® Lift vizează și fermitatea. La consultație alegem varianta potrivită.',
      },
      {
        question: 'Când se văd rezultatele mezoterapiei?',
        answer:
          'Pielea arată mai hidratată în câteva zile, iar rezultatele se accentuează progresiv, de-a lungul ședințelor recomandate.',
      },
    ],
  },
  {
    slug: 'biorevitalizare',
    priceUnit: '1 ședință',
    title: 'Biorevitalizare facială',
    description:
      'Îmbunătățirea hidratării, luminozității și calității pielii, printr-un protocol injectabil adaptat.',
    metaTitle: 'Biorevitalizare în Galați | Facial Harmony Clinic by Dr. Ana',
    metaDescription:
      'Biorevitalizare facială în Galați cu Suisselle CELLBOOSTER® Lift, pentru hidratare profundă și îmbunătățirea calității pielii.',
    product: 'Suisselle CELLBOOSTER® Lift',
    intro:
      'Biorevitalizarea cu Suisselle CELLBOOSTER® Lift este destinată pielii deshidratate, lipsite de luminozitate sau cu semne ușoare de pierdere a fermității.',
    details: [
      'Consultația inițială ajută la alegerea planului potrivit în funcție de tipul de ten și obiectivul tratamentului.',
      'Tratamentul utilizează Suisselle CELLBOOSTER® Lift, un skin booster cu acid hialuronic, aminoacizi și vitamine.',
      'Ședința durează aproximativ 30 de minute, cu revenire rapidă la activitățile obișnuite.',
      'Rezultatele apar progresiv, iar necesarul de ședințe se stabilește individual.',
    ],
    pricing: [
      {
        label: 'Biorevitalizare facială — CELLBOOSTER® Lift',
        value: '1.000 lei / ședință',
      },
    ],
    faq: [
      {
        question: 'Cui i se potrivește biorevitalizarea?',
        answer:
          'Este potrivită pentru pielea deshidratată, lipsită de luminozitate sau cu semne ușoare de pierdere a fermității.',
      },
      {
        question: 'Câte ședințe de biorevitalizare sunt recomandate?',
        answer:
          'De obicei se recomandă o cură de câteva ședințe, urmată de întreținere. Numărul exact se stabilește în funcție de ten și de obiectiv.',
      },
    ],
  },
  {
    slug: 'hiperhidroza',
    priceUnit: 'ambele axile',
    title: 'Tratamentul hiperhidrozei',
    description:
      'Reducerea transpirației excesive localizate, printr-un plan medical adaptat zonei tratate.',
    metaTitle:
      'Tratamentul hiperhidrozei în Galați | Facial Harmony Clinic by Dr. Ana',
    metaDescription:
      'Tratamentul hiperhidrozei axilare cu toxină botulinică (botox) în Galați, pentru reducerea transpirației excesive printr-un protocol personalizat.',
    intro:
      'Hiperhidroza (transpirația excesivă) poate afecta confortul de zi cu zi și încrederea în sine. Tratamentul cu toxină botulinică poate reduce temporar activitatea glandelor sudoripare din zona tratată.',
    details: [
      'Începem cu o evaluare medicală pentru a stabili dacă tratamentul este potrivit.',
      'Tratamentul prezentat este destinat hiperhidrozei axilare bilaterale.',
      'Procedura constă în microinjecții superficiale și durează, de regulă, aproximativ 30 de minute.',
      'Efectul este temporar, iar răspunsul la tratament diferă de la o persoană la alta.',
    ],
    pricing: [
      {
        label: 'Hiperhidroză axilară bilaterală',
        value: '1.800 lei',
      },
    ],
    faq: [
      {
        question: 'Cât durează efectul tratamentului pentru transpirație?',
        answer:
          'Efectul toxinei botulinice în zona axilară este temporar și durează, de regulă, câteva luni, diferit de la o persoană la alta.',
      },
      {
        question: 'Se folosește botox și pentru transpirație?',
        answer:
          'Da. Toxina botulinică (botox) reduce temporar activitatea glandelor sudoripare din zona tratată, de aceea este folosită și pentru hiperhidroza axilară.',
      },
    ],
  },
];

export const values: Value[] = [
  { title: 'Ascultare', description: 'Începem cu ceea ce îți dorești.' },
  { title: 'Precizie', description: 'Explic fiecare decizie medicală.' },
  { title: 'Naturalețe', description: 'Îți păstrezi expresivitatea.' },
  { title: 'Încredere', description: 'Rămân alături de tine și după.' },
];

export const testimonials: Testimonial[] = [
  {
    quote: 'Un medic foarte competent și empatic, recomand din suflet dr. Ana!',
    author: 'Mia D.',
    source: 'Facebook',
  },
  {
    quote:
      'Doamna dr. Ana mi-a explicat cu răbdare fiecare etapă și mi-a răspuns la toate întrebările. Am apreciat atenția la detalii și felul în care m-a făcut să mă simt în largul meu.',
  },
  {
    quote: 'Recomand din suflet, o doamnă doctor minunată și foarte dedicată!',
    author: 'Andreea M.',
    source: 'Facebook',
  },
  {
    quote:
      'O experiență plăcută, de la consultație până la recomandările de după procedură. Doamna dr. Ana a ascultat ce îmi doream și mi-a explicat ce mi se potrivește. M-am simțit ascultată și bine îngrijită.',
  },
  {
    quote:
      'Frumusețea înseamnă armonie, iar lucrările doamnei doctor sunt minunate!',
    author: 'Nadia G.',
    source: 'Facebook',
  },
];

export const appointmentOptions = [
  'Consultație generală',
  'Toxină botulinică (Botox)',
  'Augmentarea buzelor',
  'Sculptra',
  'Remodelare facială',
  'Mezoterapie',
  'Biorevitalizare',
  'Hiperhidroză',
];

export const company = {
  legalName: 'AXIS CLINIC BY DR ANA SRL',
  vatId: 'CUI 55372109',
  location: 'Galați, România',
};

export const footer = {
  copyright: '© 2026 Facial Harmony Clinic by Dr. Ana',
  backToTopLabel: 'Înapoi sus',
  legalName: company.legalName,
  vatId: company.vatId,
  location: company.location,
};
