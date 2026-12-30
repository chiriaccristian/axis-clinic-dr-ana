import {
  aboutPage,
  aesthetics,
  aestheticsProcedurePath,
  brand,
  collaborationsPage,
  contactPage,
  doctor,
  home,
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
}

const clinicAddress = {
  '@type': 'PostalAddress',
  streetAddress: brand.address,
  addressLocality: brand.city,
  addressRegion: brand.city,
  addressCountry: 'RO',
};

const clinic = {
  '@type': 'MedicalClinic',
  name: brand.fullName,
  url: `${siteUrl}/`,
  telephone: brand.phone,
  address: clinicAddress,
};

const physician = {
  '@type': 'Physician',
  name: doctor.fullName,
  jobTitle: doctor.title,
  url: `${siteUrl}${paths.about}`,
  telephone: brand.phone,
  address: {
    '@type': 'PostalAddress',
    addressLocality: brand.city,
    addressCountry: 'RO',
  },
};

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
          {
            '@context': 'https://schema.org',
            '@type': 'MedicalProcedure',
            name: `${procedure.title} în ${brand.city}`,
            ...(procedure.alternateNames?.length
              ? { alternateName: procedure.alternateNames }
              : {}),
            description: procedure.metaDescription,
            url: `${siteUrl}${path}`,
            howPerformed: procedure.intro,
            provider: clinic,
          },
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
          medicalSpecialty: 'Chirurgie orală și maxilo-facială',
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
          {
            '@context': 'https://schema.org',
            '@type': 'MedicalProcedure',
            name: `${service.title} în ${brand.city}`,
            description: service.metaDescription,
            url: `${siteUrl}${path}`,
            howPerformed: service.intro,
            provider: physician,
          },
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
      schemas: [],
    },
    {
      path: '/politica-de-confidentialitate',
      title: `Politica de confidențialitate | ${brand.fullName}`,
      description: aesthetics.metaDescription,
      schemas: [],
    },
    {
      path: '/termeni-si-conditii',
      title: `Termeni și condiții | ${brand.fullName}`,
      description: aesthetics.metaDescription,
      schemas: [],
    },
  ];
}
