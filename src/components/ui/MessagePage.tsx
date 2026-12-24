'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import { Brand } from '@/components/ui/AppHeader';
import { buttonClass } from '@/components/ui/Button';

/** A whole page that only says one thing: unknown address, crash, blocked game. */
export default function MessagePage({
  label,
  title,
  body,
  homeLabel,
  alert = false,
  details,
  children,
}: {
  label?: string;
  title: string;
  body: string;
  homeLabel: string;
  alert?: boolean;
  /** In a box of its own, so that an alert does not read it out. */
  details?: ReactNode;
  /** An action before the way home. */
  children?: ReactNode;
}): React.JSX.Element {
  return (
    <main className="grid min-h-screen place-content-center justify-items-center gap-4 bg-page p-4 text-ink">
      <div
        role={alert ? 'alert' : undefined}
        className="w-full max-w-md rounded-base bg-panel p-6 shadow-lg"
      >
        <Brand />
        {label && (
          <p className="mt-4 inline-block rounded bg-panel2 px-2 py-0.5 text-xs font-semibold text-muted">
            {label}
          </p>
        )}
        <h1 className="mt-4 text-xl font-bold">{title}</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted">{body}</p>
        <div className="mt-5 flex flex-wrap items-center gap-3">
          {children}
          <Link href="/" className={buttonClass(children ? 'secondary' : 'primary')}>
            {homeLabel}
          </Link>
        </div>
      </div>
      {details && (
        <div className="w-full max-w-md rounded-base bg-panel p-6 shadow-lg">{details}</div>
      )}
    </main>
  );
}
