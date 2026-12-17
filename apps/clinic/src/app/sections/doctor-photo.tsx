import { cn } from '@org/ui';
import { brand, doctor } from '../../content/site-content';

export interface DoctorPhotoProps {
  className?: string;
  sizes?: string;
  priority?: boolean;
}

/** Portrait of the doctor, served in AVIF/WebP with a JPEG fallback. */
export function DoctorPhoto({
  className,
  sizes = '(max-width: 800px) 100vw, 33vw',
  priority = false,
}: DoctorPhotoProps) {
  const srcSet = (format: string) =>
    [480, 768, 1024].map((w) => `/profil-${w}.${format} ${w}w`).join(', ');

  return (
    <picture>
      <source type="image/avif" srcSet={srcSet('avif')} sizes={sizes} />
      <source type="image/webp" srcSet={srcSet('webp')} sizes={sizes} />
      <img
        src="/profil.jpg"
        alt={`${doctor.fullName}, ${doctor.title.toLowerCase()}, ${brand.city}`}
        width={768}
        height={1024}
        fetchPriority={priority ? 'high' : 'auto'}
        decoding="async"
        className={cn(
          'h-full w-full object-cover object-[center_18%]',
          className,
        )}
      />
    </picture>
  );
}
