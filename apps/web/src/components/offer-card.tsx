import type { ComponentType, ReactNode } from 'react';
import { DisclosureSummary } from './ui/disclosure';

/**
 * Shared shells for partner offers (eSIM, insurance, tours): the anchored section card and the
 * offer card. All offers of one section use the same card style; none is visually preferred
 * unless the section itself says why (eSIM "best value" by price per GB).
 */
export function OfferSection({
  id,
  icon: Icon,
  iconClassName,
  title,
  subtitle,
  className = '',
  busy,
  collapsible,
  children,
}: {
  id: string;
  icon: ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;
  /** Icon tile colours, e.g. "bg-violet-50 text-violet-600". */
  iconClassName: string;
  title: string;
  subtitle?: ReactNode;
  className?: string;
  busy?: boolean;
  /**
   * Country page "Səfər üçün": a closed `<details>` row inside an inset list (title, optional
   * "from" price on the right); the offers stay in the HTML. The heading becomes an h3.
   */
  collapsible?: { value?: string | null };
  children: ReactNode;
}) {
  if (collapsible)
    return (
      <section
        id={id}
        aria-labelledby={`${id}-title`}
        aria-busy={busy || undefined}
        className={`min-w-0 scroll-mt-20 ${className}`}
      >
        <details className="group/disclosure">
          <DisclosureSummary
            icon={<Icon className="size-[1.125rem]" aria-hidden />}
            title={title}
            heading="h3"
            headingId={`${id}-title`}
            value={collapsible.value ?? undefined}
          />
          <div className="px-4 pb-4">
            {subtitle ? <p className="text-subhead text-secondary-label">{subtitle}</p> : null}
            {children}
          </div>
        </details>
      </section>
    );
  return (
    <section
      id={id}
      aria-labelledby={`${id}-title`}
      aria-busy={busy || undefined}
      className={`min-w-0 scroll-mt-20 rounded-[1.75rem] bg-white p-6 shadow-soft ring-1 ring-ink-100 sm:p-8 ${className}`}
    >
      <div className="flex items-start gap-3">
        <span className={`grid size-11 shrink-0 place-items-center rounded-xl ${iconClassName}`}>
          <Icon className="size-5" aria-hidden />
        </span>
        <div className="min-w-0">
          <h2 id={`${id}-title`} className="text-lg font-bold">
            {title}
          </h2>
          {subtitle ? <p className="mt-0.5 text-sm text-ink-500">{subtitle}</p> : null}
        </div>
      </div>
      {children}
    </section>
  );
}

export function OfferCard({
  children,
  className = 'ring-ink-100',
}: {
  children: ReactNode;
  /** Ring/background classes; defaults to the neutral style. */
  className?: string;
}) {
  return (
    <li className={`relative flex flex-col gap-3 rounded-2xl p-4 ring-1 ${className}`}>
      {children}
    </li>
  );
}

/** 44 px partner button that opens in a new tab through `/go`. */
export function OfferLink({
  href,
  children,
  title,
  ariaLabel,
  kind = 'primary',
  className = '',
}: {
  href: string;
  children: ReactNode;
  title?: string;
  ariaLabel?: string;
  kind?: 'primary' | 'secondary';
  className?: string;
}) {
  return (
    <a
      href={href}
      target="_blank"
      rel="sponsored nofollow noopener"
      title={title}
      aria-label={ariaLabel}
      className={`inline-flex min-h-11 items-center justify-center gap-1 rounded-xl px-4 text-sm font-semibold ${
        kind === 'primary'
          ? 'bg-ink-900 text-white hover:bg-ink-700'
          : 'bg-white text-ink-900 ring-1 ring-ink-200 hover:bg-ink-50'
      } ${className}`}
    >
      {children}
    </a>
  );
}
