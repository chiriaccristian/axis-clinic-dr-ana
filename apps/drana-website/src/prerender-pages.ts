import {
  aboutPage,
  aesthetics,
  aestheticsProcedurePath,
  brand,
  collaborationsPage,
  contactPage,
  doctor,
  home,
  instagramAccounts,
  paths,
  procedures,
  ProcedureFaq,
  surgery,
  surgeryHub,
  surgeryServicePath,
} from './content/site-content';

/** Site origin used for canonical links, structured data and the sitemap. */
export const siteUrl = 'https://drana.ro';

export interface PrerenderPage {
  path: string;
  /** Full document title. */
  title: string;
  description: string;
  schemas: object[];
  /**
   * Last real change of the page content (YYYY-MM-DD), for the sitemap.
   * Left out when unknown: the sitemap then carries no lastmod for it.
   */
  lastModified?: string;
}

const clinicAddress = {
  '@type': 'PostalAddress',
  streetAddress: brand.address,
  addressLocality: brand.city,
  addressRegion: brand.city,
  addressCountry: 'RO',
};

/** Same id as the Physician in index.html, so every page points to one doctor. */
const physicianId = `${siteUrl}${paths.about}#medic`;
const physicianRef = { '@id': physicianId };

const physician = {
  '@type': 'Physician',
  '@id': physicianId,
  name: doctor.fullName,
  jobTitle: doctor.title,
  url: `${siteUrl}${paths.about}`,
  telephone: brand.phone,
  address: {
    '@type': 'PostalAddress',
    addressLocality: brand.city,
    addressCountry: 'RO',
  },
  sameAs: [
    instagramAccounts.aesthetics.href.split('?')[0],
    instagramAccounts.surgery.href,
    brand.facebook.split('?')[0],
  ],
};

/**
 * The aesthetics practice, the only line with a known address (the clinic
 * where the aesthetic consultations take place). Surgery is done in partner
 * clinics and declares no address.
 */
const aestheticsClinicId = `${siteUrl}${paths.aesthetics}#clinica`;

/** Short form, as the provider of each aesthetic procedure. */
const aestheticsClinicSummary = {
  '@type': 'MedicalClinic',
  '@id': aestheticsClinicId,
  name: brand.fullName,
  url: `${siteUrl}${paths.aesthetics}`,
  telephone: brand.phone,
  address: clinicAddress,
};

const aestheticsClinic = {
  '@context': 'https://schema.org',
  ...aestheticsClinicSummary,
  email: brand.email,
  hasMap: brand.mapsHref,
  employee: physicianRef,
  availableService: procedures.map((procedure) => ({
    '@type': 'MedicalProcedure',
    name: procedure.title,
    url: `${siteUrl}${aestheticsProcedurePath(procedure.slug)}`,
  })),
};

/** The procedure as a medical topic, and who offers it, as two objects. */
function procedureSchemas(
  name: string,
  description: string,
  howPerformed: string,
  url: string,
  provider: object,
  alternateName?: string[],
): object[] {
  return [
    {
      '@context': 'https://schema.org',
      '@type': 'MedicalProcedure',
      name,
      ...(alternateName?.length ? { alternateName } : {}),
      description,
      url,
      howPerformed,
    },
    {
      '@context': 'https://schema.org',
      '@type': 'Service',
      name,
      serviceType: name,
      url,
      provider,
      areaServed: { '@type': 'City', name: brand.city },
    },
  ];
}

function faqSchema(faq: ProcedureFaq[] | undefined): object[] {
  if (!faq?.length) {
    return [];
  }
  return [
    {
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: faq.map((item) => ({
        '@type': 'Question',
        name: item.question,
        acceptedAnswer: { '@type': 'Answer', text: item.answer },
      })),
    },
  ];
}

function breadcrumbs(items: { name: string; path: string }[]): object {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: item.name,
      item: `${siteUrl}${item.path}`,
    })),
  };
}

/** Every page that is rendered to static HTML at build time, with its head data. */
export function prerenderPages(): PrerenderPage[] {
  const aestheticsCrumb = { name: 'Estetică facială', path: paths.aesthetics };
  const surgeryCrumb = {
    name: 'Chirurgie maxilo-facială',
    path: paths.surgery,
  };
  const homeCrumb = { name: 'Acasă', path: paths.home };

  return [
    {
      path: paths.home,
      title: home.metaTitle,
      description: home.metaDescription,
      schemas: [],
    },
    {
      path: paths.aesthetics,
      title: aesthetics.metaTitle,
      description: aesthetics.metaDescription,
      schemas: [
        aestheticsClinic,
        ...faqSchema(aesthetics.faq.items),
        breadcrumbs([homeCrumb, aestheticsCrumb]),
      ],
    },
    ...procedures.map((procedure) => {
      const path = aestheticsProcedurePath(procedure.slug);
      return {
        path,
        title: procedure.metaTitle,
        description: procedure.metaDescription,
        schemas: [
          ...procedureSchemas(
            `${procedure.title} în ${brand.city}`,
            procedure.metaDescription,
            procedure.intro,
            `${siteUrl}${path}`,
            aestheticsClinicSummary,
            procedure.alternateNames,
          ),
          ...faqSchema(procedure.faq),
          breadcrumbs([
            homeCrumb,
            aestheticsCrumb,
            { name: procedure.title, path },
          ]),
        ],
      };
    }),
    {
      path: paths.surgery,
      title: surgeryHub.metaTitle,
      description: surgeryHub.metaDescription,
      schemas: [
        {
          '@context': 'https://schema.org',
          ...physician,
          availableService: surgery.services.map((service) => ({
            '@type': 'MedicalProcedure',
            name: service.title,
            url: `${siteUrl}${surgeryServicePath(service.slug)}`,
          })),
        },
        ...faqSchema(surgeryHub.faq.items),
        breadcrumbs([homeCrumb, surgeryCrumb]),
      ],
    },
    ...surgery.services.map((service) => {
      const path = surgeryServicePath(service.slug);
      return {
        path,
        title: service.metaTitle,
        description: service.metaDescription,
        schemas: [
          ...procedureSchemas(
            `${service.title} în ${brand.city}`,
            service.metaDescription,
            service.intro,
            `${siteUrl}${path}`,
            physician,
          ),
          ...faqSchema(service.faq),
          breadcrumbs([homeCrumb, surgeryCrumb, { name: service.title, path }]),
        ],
      };
    }),
    {
      path: paths.about,
      title: aboutPage.metaTitle,
      description: aboutPage.metaDescription,
      schemas: [{ '@context': 'https://schema.org', ...physician }],
    },
    {
      path: paths.collaborations,
      title: collaborationsPage.metaTitle,
      description: collaborationsPage.metaDescription,
      schemas: [
        { '@context': 'https://schema.org', ...physician },
        breadcrumbs([
          homeCrumb,
          { name: 'Colaborări medicale', path: paths.collaborations },
        ]),
      ],
    },
    {
      path: paths.contact,
      title: contactPage.metaTitle,
      description: contactPage.metaDescription,
      schemas: [aestheticsClinic],
    },
    {
      path: '/politica-de-confidentialitate',
      title: `Politica de confidențialitate | ${brand.fullName}`,
      description:
        'Cum sunt folosite datele trimise prin drana.ro, ce cookie-uri folosește site-ul, cum îți schimbi preferințele și cum contactezi operatorul datelor.',
      schemas: [],
    },
    {
      path: '/termeni-si-conditii',
      title: `Termeni și condiții | ${brand.fullName}`,
      description:
        'Condițiile de utilizare a site-ului drana.ro, cum funcționează solicitările de programare și datele operatorului site-ului.',
      schemas: [],
    },
  ];
}
