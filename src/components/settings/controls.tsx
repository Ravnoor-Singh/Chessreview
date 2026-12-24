'use client';

import { cloneElement, useId, type ReactElement } from 'react';
import { moveFocus } from '@/lib/tabs';

/** Shared form controls: settings page, quick settings drawer, engine panel. */

export function Toggle({
  checked,
  onChange,
  label,
  'aria-describedby': describedBy,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  'aria-describedby'?: string;
}): React.JSX.Element {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      aria-describedby={describedBy}
      onClick={() => onChange(!checked)}
      className="flex h-6 w-11 shrink-0 items-center rounded-full"
    >
      {/* The picture is a child so that a larger touch target cannot stretch it. */}
      <span
        className={`relative block h-6 w-11 rounded-full transition-colors ${
          checked
            ? 'bg-accent ring-1 ring-inset ring-accent'
            : 'bg-hover ring-1 ring-inset ring-muted'
        }`}
      >
        <span
          className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow ring-1 ring-black/20 transition-all ${
            checked ? 'left-[22px]' : 'left-0.5'
          }`}
        />
      </span>
    </button>
  );
}

/** One Tab stop; the arrow keys choose, as in a native radio group. */
export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
  'aria-describedby': describedBy,
}: {
  label: string;
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (v: T) => void;
  'aria-describedby'?: string;
}): React.JSX.Element {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      aria-describedby={describedBy}
      onKeyDown={(e) => moveFocus(e, '[role="radio"]')?.click()}
      className="inline-flex max-w-full flex-wrap overflow-hidden rounded-base border"
    >
      {options.map((opt) => (
        <button
          key={opt.value}
          type="button"
          role="radio"
          aria-checked={value === opt.value}
          tabIndex={value === opt.value ? 0 : -1}
          onClick={() => onChange(opt.value)}
          className={`px-3 py-1.5 text-sm font-medium transition-colors focus-visible:-outline-offset-4 ${
            value === opt.value
              ? 'bg-accent text-onaccent ring-2 ring-inset ring-accent focus-visible:outline-onaccent'
              : 'bg-panel2 text-ink hover:bg-hover'
          }`}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
}

export function Row({
  label,
  hint,
  children,
}: {
  label: string;
  /** What the setting does, in plain words. */
  hint?: React.ReactNode;
  /** The control; it is described by the hint. */
  children: ReactElement<{ 'aria-describedby'?: string }>;
}): React.JSX.Element {
  const hintId = useId();
  return (
    <div className="py-2">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
        <span className="min-w-0 text-sm text-ink">{label}</span>
        <span className="flex min-w-0 max-w-full items-center">
          {hint ? cloneElement(children, { 'aria-describedby': hintId }) : children}
        </span>
      </div>
      {hint && (
        <p id={hintId} className="mt-1 text-xs leading-relaxed text-muted">
          {hint}
        </p>
      )}
    </div>
  );
}

export const SELECT_CLASS =
  'min-w-0 max-w-full rounded-base border border-edge bg-panel2 px-2.5 py-1.5 text-sm text-ink focus:border-accent';

export const INPUT_CLASS =
  'w-full rounded-base border border-edge bg-page px-3 py-2.5 text-ink placeholder:text-muted focus:border-accent';

/** Rarely needed content, one press away. */
export function Disclosure({
  label,
  className = '',
  children,
}: {
  label: string;
  className?: string;
  children: React.ReactNode;
}): React.JSX.Element {
  return (
    <details className={`group ${className}`}>
      <summary className="flex min-h-10 cursor-pointer list-none items-center gap-2 rounded text-sm focus-visible:-outline-offset-2 font-semibold text-ink [&::-webkit-details-marker]:hidden">
        <span aria-hidden className="text-muted transition-transform group-open:rotate-90">
          ▸
        </span>
        {label}
      </summary>
      {children}
    </details>
  );
}

/** The chosen one of a few views: input tabs, settings tabs, summary/moves. */
export const tabClass = (active: boolean): string =>
  `min-h-9 rounded px-3 py-1.5 text-sm font-semibold leading-tight transition-colors ${
    active
      ? 'bg-panel text-ink shadow ring-2 ring-accent'
      : 'text-muted hover:bg-hover hover:text-ink'
  }`;
