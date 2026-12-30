import Link, { type LinkProps } from 'next/link';
import type { AnchorHTMLAttributes } from 'react';

type AnchorLinkProps = LinkProps & Omit<AnchorHTMLAttributes<HTMLAnchorElement>, keyof LinkProps>;
import type { ButtonHTMLAttributes } from 'react';

/**
 * One primary action per screen (`filled`), at most one `tinted` secondary, the rest `plain`
 * (HIG buttons › Style). `destructive` is for delete only. Sizes: md 44 px, lg 50 px.
 */
export type ButtonVariant = 'filled' | 'tinted' | 'plain' | 'destructive';
export type ButtonSize = 'md' | 'lg';

const VARIANT: Record<ButtonVariant, string> = {
  filled: 'bg-tint text-on-fill hover:bg-tint-pressed',
  tinted: 'bg-tint-soft text-brand-700 hover:bg-brand-100',
  plain: 'text-tint hover:bg-tint-soft',
  destructive: 'bg-destructive text-on-fill hover:bg-destructive-pressed',
};

const SIZE: Record<ButtonSize, string> = {
  md: 'min-h-11 px-4 text-subhead',
  lg: 'min-h-[3.125rem] px-5 text-headline',
};

export function buttonClass({
  variant = 'filled',
  size = 'md',
  full = false,
}: { variant?: ButtonVariant; size?: ButtonSize; full?: boolean } = {}) {
  return [
    'inline-flex items-center justify-center gap-2 rounded-control font-semibold whitespace-nowrap transition-colors',
    'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tint',
    'disabled:cursor-not-allowed disabled:opacity-50',
    VARIANT[variant],
    SIZE[size],
    full ? 'w-full' : '',
  ]
    .filter(Boolean)
    .join(' ');
}

type Style = { variant?: ButtonVariant; size?: ButtonSize; full?: boolean };

export function Button({
  variant,
  size,
  full,
  className = '',
  type = 'button',
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & Style) {
  return (
    <button
      type={type}
      className={`${buttonClass({ variant, size, full })} ${className}`.trim()}
      {...rest}
    />
  );
}

export function ButtonLink({
  variant,
  size,
  full,
  className = '',
  ...rest
}: AnchorLinkProps & Style) {
  return (
    <Link className={`${buttonClass({ variant, size, full })} ${className}`.trim()} {...rest} />
  );
}
