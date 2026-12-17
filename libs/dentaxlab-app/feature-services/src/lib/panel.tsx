import type { ReactNode } from 'react';

export function Panel({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="border border-line bg-ivory p-4 sm:p-6">
      <h2 className="font-serif text-[22px] text-wine sm:text-[24px]">
        {title}
      </h2>
      {children}
    </section>
  );
}

export function Notice({
  tone = 'info',
  children,
}: {
  tone?: 'info' | 'error';
  children: ReactNode;
}) {
  return (
    <p
      role={tone === 'error' ? 'alert' : 'status'}
      className={
        tone === 'error'
          ? 'mt-3 text-[13px] text-danger'
          : 'mt-3 text-[13px] text-muted'
      }
    >
      {children}
    </p>
  );
}
