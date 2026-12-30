import { Navigate, useParams } from 'react-router-dom';
import {
  Button,
  Container,
  DisplayHeading,
  Section,
  SectionHeading,
  SectionLabel,
  SiteFooter,
  TextLink,
} from '@org/ui';
import {
  aestheticsProceduresId,
  brand,
  doctor,
  footer,
  paths,
  procedures,
} from '../../content/site-content';
import { PageShell, openWhatsApp } from '../layout/page-shell';
import { useBackToTopHref } from '../layout/use-anchor-on-load';

export function ProcedurePage() {
  const { slug } = useParams();
  const backToTopHref = useBackToTopHref();
  const procedure = procedures.find((item) => item.slug === slug);

  if (!procedure) {
    return <Navigate to={paths.aesthetics} replace />;
  }

  const consultationMessage = `Bună ziua! Aș dori să programez o consultație pentru ${procedure.title}.`;
  const requestConsultation = () =>
    openWhatsApp(consultationMessage, 'aesthetics');

  const hasPricing = Boolean(procedure.pricing?.length);
  const faq = procedure.faq ?? [];
  const hasFaq = faq.length > 0;
  const faqTone = hasPricing ? 'blush' : 'ivory';
  const contactTone =
    Number(hasPricing) + Number(hasFaq) === 1 ? 'blush' : 'ivory';

  return (
    <PageShell current="aesthetics" whatsappMessage={consultationMessage}>
      <Section tone="ivory" className="py-12 md:pt-[105px] md:pb-[95px]">
        <Container>
          <SectionLabel>Proceduri</SectionLabel>
          <DisplayHeading>
            {procedure.title}
            <br />
            <em>în {brand.city}</em>
          </DisplayHeading>
          <p className="m-0 max-w-[680px] font-serif text-[19px] leading-[1.55] text-[#58494f] md:text-[22px]">
            {procedure.intro}
          </p>
          <div className="mt-6.25 flex flex-row flex-wrap items-center gap-5 md:mt-8.75 md:gap-6.25">
            <Button onClick={requestConsultation}>
              Solicită o consultație
            </Button>
            <TextLink
              href={`${paths.aesthetics}#${aestheticsProceduresId}`}
              className="inline-block"
            >
              Înapoi la toate procedurile
            </TextLink>
          </div>
          <p className="m-0 mt-8 max-w-[640px] border-t border-line pt-4 text-[14px] leading-[1.6] text-muted">
            {doctor.byline}{' '}
            <strong className="font-semibold text-ink">
              {doctor.fullName}
            </strong>
            , {doctor.title.toLowerCase()}.{' '}
            <a
              href={paths.about}
              className="whitespace-nowrap text-wine underline underline-offset-4 hover:no-underline"
            >
              {doctor.profileLink}
            </a>
          </p>
        </Container>
      </Section>

      <Section tone="blush" className="py-12 md:py-[110px]">
        <Container className="grid gap-[28px] md:grid-cols-[0.20fr_1.35fr] md:gap-[90px]">
          <SectionLabel>Cum lucrăm</SectionLabel>
          <div>
            <SectionHeading>
              Ce urmează
              <br />
              <em>pas cu pas.</em>
            </SectionHeading>
            <ul className="m-0 mt-[22px] list-none border-t border-line p-0 md:mt-[35px]">
              {procedure.details.map((detail) => (
                <li
                  key={detail}
                  className="border-b border-line py-[18px] text-[14px] leading-[1.8] text-[#70656a]"
                >
                  {detail}
                </li>
              ))}
            </ul>
          </div>
        </Container>
      </Section>

      {hasPricing ? (
        <Section id="pricing" tone="ivory" className="py-12 md:py-[95px]">
          <Container className="grid gap-[28px] md:grid-cols-[0.20fr_1.35fr] md:gap-[90px]">
            <SectionLabel>Tarife</SectionLabel>
            <div>
              <SectionHeading>
                Prețuri
                <br />
                <em>transparente.</em>
              </SectionHeading>
              {procedure.product && (
                <p className="m-0 mt-[18px] text-[13px] tracking-[0.04em] text-[#8b6871]">
                  Produs utilizat: {procedure.product}
                </p>
              )}
              <ul className="m-0 mt-[22px] list-none border-t border-line p-0 md:mt-[35px]">
                {procedure.pricing.map((price) => (
                  <li
                    key={price.label}
                    className="flex flex-col gap-1 border-b border-line py-[18px] text-[14px] leading-[1.8] text-[#70656a] md:flex-row md:items-baseline md:justify-between md:gap-[25px]"
                  >
                    <span>{price.label}</span>
                    <span className="font-serif text-[19px] whitespace-nowrap text-wine">
                      {price.value}
                    </span>
                  </li>
                ))}
              </ul>
              <p className="m-0 mt-[22px] max-w-[520px] text-[13px] leading-[1.8] text-muted">
                Prețurile sunt orientative și pot varia în funcție de planul
                stabilit la consultație, de cantitatea de produs necesară și de
                indicația medicală. Consultația inițială este gratuită.
              </p>
            </div>
          </Container>
        </Section>
      ) : null}

      {hasFaq ? (
        <Section id="intrebari" tone={faqTone} className="py-12 md:py-[95px]">
          <Container className="grid gap-[28px] md:grid-cols-[0.20fr_1.35fr] md:gap-[90px]">
            <SectionLabel>Întrebări</SectionLabel>
            <div>
              <SectionHeading>
                Întrebări
                <br />
                <em>frecvente.</em>
              </SectionHeading>
              <dl className="m-0 mt-[22px] border-t border-line p-0 md:mt-[35px]">
                {faq.map((item) => (
                  <div
                    key={item.question}
                    className="border-b border-line py-[18px]"
                  >
                    <dt className="font-serif text-[19px] leading-[1.4] text-wine">
                      {item.question}
                    </dt>
                    <dd className="m-0 mt-2 text-[14px] leading-[1.8] text-[#70656a]">
                      {item.answer}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
          </Container>
        </Section>
      ) : null}

      <Section tone={contactTone} className="pt-12 pb-0 md:pt-[95px] md:pb-0">
        <Container>
          <SectionLabel>Contact</SectionLabel>
          <SectionHeading className="my-[18px] md:my-[22px]">
            Primul pas este
            <br />
            <em>o conversație.</em>
          </SectionHeading>
          <p className="max-w-[440px] text-[15px] leading-[1.8] text-[#70656a]">
            Programează o consultație gratuită pentru{' '}
            {procedure.nameInSentence ?? procedure.title.toLowerCase()} și
            discutăm despre ce ți se potrivește.
          </p>
          <Button className="mt-[25px]" onClick={requestConsultation}>
            Trimite o solicitare
          </Button>
        </Container>
        <Container>
          <SiteFooter
            copyright={footer.copyright}
            backToTopLabel={footer.backToTopLabel}
            backToTopHref={backToTopHref}
            instagramHref={brand.instagram}
            facebookHref={brand.facebook}
            legalName={footer.legalName}
            vatId={footer.vatId}
            location={footer.location}
          />
        </Container>
      </Section>
    </PageShell>
  );
}
