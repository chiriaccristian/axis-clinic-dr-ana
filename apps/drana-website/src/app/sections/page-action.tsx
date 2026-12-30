import { ReactNode } from 'react';
import { cn } from '@org/ui';
import { HomeLink } from '../../content/site-content';
import { openWhatsApp } from '../layout/page-shell';

export const focusRing =
  'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2';

/** Button sizes shared by every call to action on the page (44px+ touch target). */
export const buttonBase = cn(
  'inline-flex min-h-[46px] cursor-pointer items-center justify-center px-[22px] py-[13px] text-center text-[14px] no-underline transition-colors',
  focusRing,
);

export const buttonStyles = {
  wine: 'border border-wine bg-wine text-[#f9efea] hover:border-ink hover:bg-ink focus-visible:outline-wine',
  wineOutline:
    'border border-wine bg-transparent text-wine hover:bg-wine/5 focus-visible:outline-wine',
  cream:
    'border border-[#f9efea] bg-[#f9efea] text-wine hover:bg-white focus-visible:outline-[#f9efea]',
  creamOutline:
    'border border-[#f9efea] bg-transparent text-[#f9efea] hover:bg-[#f9efea]/10 focus-visible:outline-[#f9efea]',
} as const;

export interface ActionProps {
  link: HomeLink;
  className: string;
  children?: ReactNode;
}

/** A link to a page or anchor, or a button that opens WhatsApp with a prepared message. */
export function Action({ link, className, children }: ActionProps) {
  const content = children ?? link.label;

  if (link.href) {
    return (
      <a href={link.href} className={className}>
        {content}
      </a>
    );
  }

  return (
    <button
      type="button"
      className={className}
      onClick={() => openWhatsApp(link.whatsapp, link.audience)}
    >
      {content}
    </button>
  );
}
