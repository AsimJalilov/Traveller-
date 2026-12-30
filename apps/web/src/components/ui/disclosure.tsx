import { ChevronDown } from 'lucide-react';
import type { ReactNode } from 'react';

/**
 * Progressive disclosure inside a grouped inset list (HIG layout › Best practices): a native
 * `<details>` row that looks like an `InsetRow` with a chevron that turns when open. The content
 * stays in the DOM (SEO, find-in-page) and works without JavaScript.
 */
export function DisclosureSummary({
  icon,
  title,
  heading,
  headingId,
  subtitle,
  value,
  accent,
}: {
  /** Decorative icon (aria-hidden); the title carries the meaning. */
  icon?: ReactNode;
  title: ReactNode;
  /** Render the title as a heading (document outline) or plain text. */
  heading?: 'h2' | 'h3';
  headingId?: string;
  subtitle?: ReactNode;
  /** Short value on the right, e.g. "33 ölkə" or "8,81 ₼-dan". */
  value?: ReactNode;
  /** Colour bar before the title (visa groups); always paired with the text title. */
  accent?: string;
}) {
  const Title = heading ?? 'span';
  return (
    <summary className="flex min-h-11 cursor-pointer list-none items-center gap-3 px-4 py-2.5 text-label transition-colors hover:bg-ink-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-tint [&::-webkit-details-marker]:hidden">
      {accent ? (
        <span aria-hidden className={`h-8 w-1.5 shrink-0 self-center rounded-full ${accent}`} />
      ) : null}
      {icon ? (
        <span
          aria-hidden
          className="grid size-8 shrink-0 place-items-center rounded-lg bg-tint-soft text-tint"
        >
          {icon}
        </span>
      ) : null}
      <span className="min-w-0 flex-1">
        <Title id={headingId} className="block text-body font-normal">
          {title}
        </Title>
        {subtitle ? (
          <span className="block text-subhead text-secondary-label">{subtitle}</span>
        ) : null}
      </span>
      {value ? (
        <span className="shrink-0 text-right text-body text-secondary-label tabular-nums">
          {value}
        </span>
      ) : null}
      <ChevronDown
        aria-hidden
        className="size-5 shrink-0 text-ink-500 transition-transform group-open/disclosure:rotate-180"
      />
    </summary>
  );
}

/** One `<details>` row of an `InsetList` (renders the `<li>`). */
export function DisclosureRow({
  id,
  open = false,
  children,
  ...summary
}: Parameters<typeof DisclosureSummary>[0] & {
  id?: string;
  open?: boolean;
  children: ReactNode;
}) {
  return (
    <li id={id} className="scroll-mt-20">
      <details open={open} className="group/disclosure">
        <DisclosureSummary {...summary} />
        <div className="px-4 pt-1 pb-4">{children}</div>
      </details>
    </li>
  );
}

/**
 * A whole card behind one closed row (progressive disclosure for secondary tools such as the
 * assistant or slot reports). The card inside renders `bare` (no own chrome, heading sr-only).
 */
export function DisclosureCard({
  open = false,
  children,
  ...summary
}: Parameters<typeof DisclosureSummary>[0] & { open?: boolean; children: ReactNode }) {
  return (
    <details
      open={open}
      className="group/disclosure overflow-hidden rounded-group bg-surface ring-1 ring-separator"
    >
      <DisclosureSummary {...summary} />
      <div className="border-t border-separator">{children}</div>
    </details>
  );
}
