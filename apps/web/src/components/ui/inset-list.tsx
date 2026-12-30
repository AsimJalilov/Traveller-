import Link from 'next/link';
import { ChevronRight, ExternalLink } from 'lucide-react';
import type { ReactNode } from 'react';

/**
 * Grouped inset list (HIG lists-and-tables): a white rounded group of rows with hairline
 * separators on the grouped background. Rows are 44 px or taller, the whole row is the target.
 */
export function InsetList({
  title,
  id,
  footer,
  children,
  className = '',
}: {
  title?: string;
  id?: string;
  footer?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  const headingId = id ? `${id}-title` : undefined;
  return (
    <section id={id} aria-labelledby={headingId} className={`scroll-mt-20 ${className}`.trim()}>
      {title ? (
        <h2 id={headingId} className="mb-2 px-1 text-title-2 text-label">
          {title}
        </h2>
      ) : null}
      <ul className="divide-y divide-separator overflow-hidden rounded-group bg-surface ring-1 ring-separator">
        {children}
      </ul>
      {footer ? <p className="mt-2 px-4 text-footnote text-secondary-label">{footer}</p> : null}
    </section>
  );
}

export function InsetRow({
  href,
  icon,
  flag,
  title,
  subtitle,
  value,
  external = false,
}: {
  href: string;
  /** Official page on another site: new tab, external-link icon instead of the chevron. */
  external?: boolean;
  /** Decorative icon (aria-hidden); the title carries the meaning. */
  icon?: ReactNode;
  /** Flag emoji shown large without the tinted box (countries); decorative. */
  flag?: string;
  title: string;
  subtitle?: string;
  /** Short value on the right, e.g. "8,81 ₼-dan". */
  value?: string;
}) {
  const className =
    'flex min-h-11 items-center gap-3 px-4 py-2.5 text-label transition-colors hover:bg-ink-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-tint';
  const content = (
    <>
      {icon ? (
        <span
          aria-hidden
          className="grid size-8 shrink-0 place-items-center rounded-lg bg-tint-soft text-tint"
        >
          {icon}
        </span>
      ) : null}
      {flag ? (
        <span aria-hidden className="shrink-0 text-3xl leading-none">
          {flag}
        </span>
      ) : null}
      <span className="min-w-0 flex-1">
        <span className="block text-body">{title}</span>
        {subtitle ? (
          <span className="block text-subhead text-secondary-label">{subtitle}</span>
        ) : null}
      </span>
      {value ? <span className="shrink-0 text-body text-secondary-label">{value}</span> : null}
      {external ? (
        <ExternalLink aria-hidden className="size-4 shrink-0 text-ink-500" />
      ) : (
        <ChevronRight aria-hidden className="size-5 shrink-0 text-ink-500" />
      )}
    </>
  );
  return (
    <li>
      {external ? (
        <a href={href} target="_blank" rel="noopener noreferrer" className={className}>
          {content}
        </a>
      ) : (
        <Link href={href} className={className}>
          {content}
        </Link>
      )}
    </li>
  );
}

/** A non-interactive row of an `InsetList`: label on the left, value on the right. */
export function InsetValueRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <li className="flex min-h-11 items-center justify-between gap-4 px-4 py-2.5">
      <span className="text-body text-label">{label}</span>
      <span className="text-right text-body text-secondary-label">{children}</span>
    </li>
  );
}
