import { cn } from '@org/ui';
import {
  ResponsiveImage,
  brand,
  doctor,
  portraits,
} from '../../content/site-content';

export interface DoctorPhotoProps {
  image?: ResponsiveImage;
  className?: string;
  sizes?: string;
  priority?: boolean;
}

/** Portrait of the doctor, served in AVIF/WebP per screen width with a JPEG fallback. */
export function DoctorPhoto({
  image = portraits.doctor,
  className,
  sizes = '(max-width: 800px) 100vw, 33vw',
  priority = false,
}: DoctorPhotoProps) {
  const srcSet = (format: string) =>
    image.widths.map((w) => `${image.base}-${w}.${format} ${w}w`).join(', ');

  return (
    <picture>
      <source type="image/avif" srcSet={srcSet('avif')} sizes={sizes} />
      <source type="image/webp" srcSet={srcSet('webp')} sizes={sizes} />
      <img
        src={`${image.base}.jpg`}
        alt={
          image.alt ??
          `${doctor.fullName}, ${doctor.title.toLowerCase()}, ${brand.city}`
        }
        width={image.width}
        height={image.height}
        fetchPriority={priority ? 'high' : 'auto'}
        loading={priority ? 'eager' : 'lazy'}
        decoding="async"
        className={cn(
          'h-full w-full object-cover',
          image.positionClass,
          className,
        )}
      />
    </picture>
  );
}
