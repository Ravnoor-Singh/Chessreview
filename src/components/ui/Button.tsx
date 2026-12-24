'use client';

import type { ButtonHTMLAttributes, ReactNode } from 'react';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  children: ReactNode;
}

// Primary is for the one main action of a view, danger for destructive or
// stopping actions, secondary for everything else, ghost for quiet extras.
const RAISED = 'hover:brightness-110 active:translate-y-0.5 active:shadow-none';
const VARIANT_CLASS: Record<ButtonVariant, string> = {
  primary: `bg-accent text-onaccent shadow-key ${RAISED}`,
  secondary: 'border bg-panel2 text-ink hover:bg-hover',
  ghost: 'text-ink hover:bg-hover',
  danger: `bg-danger text-ondanger shadow-dangerkey ${RAISED}`,
};

const SIZE_CLASS: Record<ButtonSize, string> = {
  sm: 'min-h-9 px-3 py-1 text-sm',
  md: 'min-h-10 px-4 py-2 text-sm',
  lg: 'min-h-12 px-5 py-2.5 text-base',
};

/** The look of a button, for links that lead somewhere like one. */
export const buttonClass = (
  variant: ButtonVariant = 'primary',
  size: ButtonSize = 'md',
  className = '',
): string =>
  `inline-flex items-center justify-center gap-2 rounded-base font-semibold transition disabled:cursor-not-allowed disabled:opacity-60 ${VARIANT_CLASS[variant]} ${SIZE_CLASS[size]} ${className}`;

export default function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled,
  children,
  className = '',
  type = 'button',
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={buttonClass(variant, size, className)}
      {...rest}
    >
      {loading && (
        <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24" fill="none" aria-hidden>
          <circle
            cx="12"
            cy="12"
            r="10"
            stroke="currentColor"
            strokeWidth="4"
            className="opacity-25"
          />
          <path
            d="M22 12a10 10 0 0 0-10-10v4a6 6 0 0 1 6 6h4z"
            fill="currentColor"
            className="opacity-90"
          />
        </svg>
      )}
      {children}
    </button>
  );
}
