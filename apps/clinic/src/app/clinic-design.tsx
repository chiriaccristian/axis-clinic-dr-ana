import { useEffect } from 'react';
import { procedures, testimonials, values } from '../content/site-content';
import { PageShell, openWhatsApp } from './layout/page-shell';
import { AboutSection } from './sections/about-section';
import { ContactSection } from './sections/contact-section';
import { HeroSection } from './sections/hero-section';
import { PhilosophySection } from './sections/philosophy-section';
import { ServicesSection } from './sections/services-section';
import { TestimonialsSection } from './sections/testimonials-section';

/** Facial aesthetics page (/estetica-faciala): the former home page, unchanged. */
export function ClinicDesign() {
  useEffect(() => {
    if (window.location.hash !== '#servicii') {
      return;
    }

    const focusServices = () => {
      const services = document.getElementById('servicii');
      services?.focus({ preventScroll: true });
    };

    requestAnimationFrame(focusServices);
  }, []);

  const requestAppointment = () => openWhatsApp();

  return (
    <PageShell current="aesthetics">
      <HeroSection onRequestAppointment={requestAppointment} />
      <ServicesSection procedures={procedures} />
      <AboutSection />
      <PhilosophySection values={values} />
      <TestimonialsSection testimonials={testimonials} />
      <ContactSection onRequestAppointment={requestAppointment} />
    </PageShell>
  );
}
