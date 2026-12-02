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
  email: 'facial.harmony@drana.ro',
  addressName: 'ELIA Clinic',
  address: 'Strada Cosminului nr. 13',
  mapsHref:
    'https://www.google.com/maps/search/?api=1&query=Strada%20Cosminului%2013%2C%20Gala%C8%9Bi',
  instagram:
    'https://www.instagram.com/facial_harmony_by_dr_ana?igsh=MWwxNmFqbzF6ZnFqcw%3D%3D&utm_source=qr',
  facebook: 'https://www.facebook.com/share/1F8ECLDVkN/?mibextid=wwXIfr',
};

export function whatsappHref(message: string) {
  return `https://wa.me/${brand.whatsapp}?text=${encodeURIComponent(message)}`;
}

/**
 * Seasonal promotion shown in an auto-opening modal, once per browser session.
 * After `endsAt` the modal is no longer shown; replace or remove this entry for
 * the next campaign (changing `id` also resets who has already seen it).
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

export const navLinks = [
  { id: 'despre', label: 'Despre Dr. Ana' },
  { id: 'servicii', label: 'Proceduri' },
  { id: 'filozofie', label: 'Abordare' },
  { id: 'recenzii', label: 'Recenzii' },
  { id: 'contact', label: 'Contact' },
];

export const procedures: Procedure[] = [
  {
    slug: 'toxina-botulinica',
    title: 'Toxină botulinică (Botox)',
    description:
      'Botox pentru ridurile de expresie de pe frunte, dintre sprâncene și din jurul ochilor, cu păstrarea expresivității naturale a feței.',
    metaTitle: 'Botox Galați — toxină botulinică pentru riduri | Dr. Ana',
    metaDescription:
      'Botox în Galați: tratament cu toxină botulinică pentru ridurile de expresie (frunte, glabelă, „laba gâștei”), de la 800 lei. Consultație gratuită.',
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
    title: 'Augmentarea buzelor',
    description:
      'Contur, hidratare și volum armonios, adaptate proporțiilor feței pentru un rezultat natural.',
    metaTitle: 'Augmentarea buzelor cu acid hialuronic în Galați | Dr. Ana',
    metaDescription:
      'Augmentarea buzelor în Galați cu acid hialuronic RESTYLANE, pentru contur, hidratare și volum adaptate proporțiilor feței.',
    product: 'Acid hialuronic RESTYLANE',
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
        question: 'Cât durează rezultatul augmentării buzelor?',
        answer:
          'Acidul hialuronic se resoarbe treptat, iar rezultatul durează, de regulă, între 6 și 12 luni, în funcție de produs, de cantitate și de metabolismul fiecărei persoane.',
      },
      {
        question: 'Cât timp sunt umflate buzele după procedură?',
        answer:
          'Umflarea și eventualele vânătăi sunt temporare și se reduc, de obicei, în câteva zile. Forma finală se apreciază după aproximativ două săptămâni.',
      },
      {
        question: 'Rezultatul arată natural?',
        answer:
          'Planul pornește de la proporțiile feței tale. Scopul este un contur și o hidratare armonioase, nu un volum exagerat.',
      },
    ],
  },
  {
    slug: 'acid-hialuronic',
    title: 'Acid hialuronic (filler)',
    description:
      'Refacerea volumului și conturarea feței cu acid hialuronic, pentru riduri statice, șanțuri și contur, cu rezultat natural.',
    metaTitle:
      'Acid hialuronic în Galați — filler pentru riduri și volum | Dr. Ana',
    metaDescription:
      'Tratamente cu acid hialuronic în Galați: filler pentru riduri, șanțuri nazo-labiale, pomeți, bărbie și contur facial, cu RESTYLANE. Consultație gratuită.',
    product: 'Acid hialuronic RESTYLANE',
    alternateNames: ['Filler acid hialuronic', 'Fillere faciale'],
    intro:
      'Acidul hialuronic este o substanță prezentă natural în piele. Injectat sub formă de filler, poate reface volumul pierdut, poate atenua ridurile și poate redefini conturul feței, cu păstrarea expresivității.',
    details: [
      'Începem cu o consultație gratuită în care evaluăm proporțiile feței și discutăm ce te deranjează.',
      'Planul poate include, în funcție de indicația medicală, șanțurile nazo-labiale, pomeții, bărbia, linia mandibulei sau buzele.',
      'Produsul RESTYLANE și cantitatea sunt alese individual, pentru un rezultat armonios, nu exagerat.',
      'Procedura durează, de regulă, 30–45 de minute, iar umflarea ușoară sau vânătăile sunt temporare.',
      'Recomandările de după procedură și controlul sunt discutate individual.',
    ],
    pricing: [],
    faq: [
      {
        question: 'Cât durează efectul acidului hialuronic?',
        answer:
          'În funcție de zona tratată și de produs, efectul durează, de regulă, între 6 și 18 luni. Acidul hialuronic se resoarbe treptat, în mod natural.',
      },
      {
        question: 'Care este diferența dintre acid hialuronic și botox?',
        answer:
          'Toxina botulinică (botox) relaxează mușchii care produc ridurile de expresie. Acidul hialuronic umple și reface volumul acolo unde s-a pierdut. Cele două tratamente se pot combina, iar la consultație stabilim ce ți se potrivește.',
      },
      {
        question: 'Cât costă tratamentul cu acid hialuronic?',
        answer:
          'Prețul depinde de zonă și de cantitatea de produs necesară și se stabilește la consultația inițială, care este gratuită. Pentru buze, prețurile pornesc de la 1.200 lei.',
      },
    ],
  },
  {
    slug: 'sculptra',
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
      'Pot apărea umflare, vânătăi, sensibilitate sau noduli; riscurile, contraindicațiile și recomandările post-procedură sunt discutate la consultație.',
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
    title: 'Remodelare și conturare facială',
    description:
      'Remodelare și conturare facială pentru bărbia dublă, cu beneficii pentru fermitatea, hidratarea și aspectul pielii.',
    metaTitle:
      'Remodelare facială cu CELLBOOSTER Shape în Galați | Facial Harmony Clinic by Dr. Ana',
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
          'Pot apărea umflare ușoară sau sensibilitate locală, care trec de obicei în câteva zile. Activitățile obișnuite pot fi reluate rapid.',
      },
    ],
  },
  {
    slug: 'mezoterapie',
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
    title: 'Tratamentul hiperhidrozei',
    description:
      'Reducerea transpirației excesive localizate, printr-un plan medical adaptat zonei tratate.',
    metaTitle:
      'Tratamentul hiperhidrozei în Galați | Facial Harmony Clinic by Dr. Ana',
    metaDescription:
      'Tratamentul hiperhidrozei axilare cu toxină botulinică (botox) în Galați, pentru reducerea transpirației excesive printr-un protocol personalizat.',
    intro:
      'Hiperhidroza poate afecta confortul de zi cu zi și încrederea în sine. Tratamentul cu toxină botulinică poate reduce temporar activitatea glandelor sudoripare din zona tratată.',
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
  'Acid hialuronic',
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
