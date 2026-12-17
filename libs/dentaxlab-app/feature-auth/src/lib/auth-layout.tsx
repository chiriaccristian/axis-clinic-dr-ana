import type { ReactNode } from 'react';
import { Wordmark } from './wordmark';

/** Centered card used by the login and invitation pages. */
export function AuthLayout({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <main className="flex min-h-dvh items-start justify-center bg-blush px-4 pt-[max(2.5rem,env(safe-area-inset-top))] pb-10 sm:items-center">
      <div className="flex w-full max-w-[400px] flex-col gap-6">
        <Wordmark className="block text-center text-[40px] leading-none text-ink" />
        <div className="w-full rounded-2xl border border-line bg-ivory px-6 py-8 sm:px-8 sm:py-10">
          <h1 className="font-serif text-[32px] leading-tight text-wine">
            {title}
          </h1>
          {children}
        </div>
      </div>
    </main>
  );
}

export function FormError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p role="alert" className="text-[13px] text-danger">
      {message}
    </p>
  );
}
