import { Container } from '@org/ui';
import { aboutPage, directions, doctor } from '../../content/site-content';
import { PageFooter, PageShell } from '../layout/page-shell';
import { DoctorPhoto } from '../sections/doctor-photo';

export function AboutPage() {
  return (
    <PageShell current="about">
      <section className="bg-ivory py-12 md:py-20">
        <Container className="grid items-center gap-10 md:grid-cols-[1fr_1.05fr] md:gap-16">
          <div>
            <p className="m-0 mb-4 text-[13px] text-muted">Despre</p>
            <h1 className="m-0 font-serif text-[44px] leading-[1.05] font-normal tracking-[-0.03em] text-ink md:text-[58px]">
              {doctor.fullName}
            </h1>
            <p className="m-0 mt-2 text-[15px] text-muted">{doctor.title}</p>
            {aboutPage.paragraphs.map((paragraph) => (
              <p
                key={paragraph}
                className="m-0 mt-5 max-w-[60ch] font-serif text-[19px] leading-[1.55] text-[#58494f] md:text-[21px]"
              >
                {paragraph}
              </p>
            ))}
            <div className="mt-8 flex flex-wrap gap-5 text-[14px]">
              {directions.map((direction) => (
                <a
                  key={direction.id}
                  href={direction.href}
                  className="text-wine underline"
                >
                  {direction.title} {direction.titleEm}
                </a>
              ))}
            </div>
          </div>
          <div className="h-[460px] md:h-[560px]">
            <DoctorPhoto sizes="(max-width: 800px) 100vw, 50vw" priority />
          </div>
        </Container>
      </section>
      <PageFooter />
    </PageShell>
  );
}
