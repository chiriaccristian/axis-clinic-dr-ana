import { useEffect, useState } from 'react';
import { Container, cn } from '@org/ui';
import { promo } from '../../content/site-content';
import { openWhatsApp } from '../layout/page-shell';
import { buttonBase, buttonStyles } from './page-action';

const IMAGE_SIZES = '(max-width: 800px) calc(100vw - 40px), 360px';

export function isPromoActive(now: Date, endsAt: string): boolean {
  return now.getTime() <= Date.parse(endsAt);
}

/**
 * The current aesthetics campaign, as a quiet section of the aesthetics page
 * (no automatic pop-up). Pages are pre-rendered, so the end date is checked
 * in the browser after loading: an expired campaign never shows.
 */
export function PromoSection() {
  const [active, setActive] = useState(false);

  useEffect(() => {
    setActive(isPromoActive(new Date(), promo.endsAt));
  }, []);

  if (!active) {
    return null;
  }

  const { image } = promo;
  const srcSet = (format: string) =>
    [480, 768, 1024]
      .map((w) => `${image.base}-${w}.${format} ${w}w`)
      .join(', ');

  return (
    <section aria-labelledby="aesthetics-promo-title" className="bg-ivory">
      <Container className="grid items-center gap-6 border-b border-line py-10 md:grid-cols-[360px_1fr] md:gap-12 md:py-12">
        <picture>
          <source
            type="image/avif"
            srcSet={srcSet('avif')}
            sizes={IMAGE_SIZES}
          />
          <source
            type="image/webp"
            srcSet={srcSet('webp')}
            sizes={IMAGE_SIZES}
          />
          <img
            src={`${image.base}.jpg`}
            alt={image.alt}
            width={image.width}
            height={image.height}
            loading="lazy"
            className="mx-auto block h-auto w-full max-w-[360px]"
          />
        </picture>
        <div>
          <h2
            id="aesthetics-promo-title"
            className="m-0 font-serif text-[30px] leading-[1.1] font-normal text-wine md:text-[38px]"
          >
            {promo.dialogLabel}
          </h2>
          <p className="m-0 mt-3 max-w-[52ch] text-[15px] leading-[1.7] text-[#5d4b52]">
            {promo.ctaHint}
          </p>
          <button
            type="button"
            className={cn(buttonBase, buttonStyles.wine, 'mt-6')}
            onClick={() => openWhatsApp(promo.whatsappMessage, 'aesthetics')}
          >
            {promo.ctaLabel}
          </button>
        </div>
      </Container>
    </section>
  );
}
