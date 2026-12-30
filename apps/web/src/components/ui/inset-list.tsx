import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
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
  title,
  subtitle,
  value,
}: {
  href: string;
  /** Decorative icon (aria-hidden); the title carries the meaning. */
  icon?: ReactNode;
  title: string;
  subtitle?: string;
  /** Short value on the right, e.g. "8,81 ₼-dan". */
  value?: string;
}) {
  return (
    <li>
      <Link
        href={href}
        className="flex min-h-11 items-center gap-3 px-4 py-2.5 text-label transition-colors hover:bg-ink-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-tint"
      >
        {icon ? (
          <span
            aria-hidden
            className="grid size-8 shrink-0 place-items-center rounded-lg bg-tint-soft text-tint"
          >
            {icon}
          </span>
        ) : null}
        <span className="min-w-0 flex-1">
          <span className="block text-body">{title}</span>
          {subtitle ? (
            <span className="block text-subhead text-secondary-label">{subtitle}</span>
          ) : null}
        </span>
        {value ? <span className="shrink-0 text-body text-secondary-label">{value}</span> : null}
        <ChevronRight aria-hidden className="size-5 shrink-0 text-ink-500" />
      </Link>
    </li>
  );
}
