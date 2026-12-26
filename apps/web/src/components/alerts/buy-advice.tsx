import Link from 'next/link';
import {
  AlertTriangle,
  Award,
  BarChart3,
  CalendarClock,
  ChevronDown,
  CircleHelp,
  Equal,
  Hourglass,
  Info,
  ShoppingCart,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import type { BuyAdviceState } from '@travelapp/core';
import type { Messages } from '@travelapp/i18n';
import { RetryButton } from '@/components/retry-button';
import type { AdviceView } from '@/lib/buy-advice';

/** Icon + word + tone per state: the word is always printed, so it never relies on colour. */
const STATE_ICON = {
  buy: ShoppingCart,
  wait: Hourglass,
  normal: Equal,
  unknown: CircleHelp,
} as const;

const TONE: Record<BuyAdviceState, string> = {
  buy: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  wait: 'bg-amber-50 text-amber-900 ring-amber-200',
  normal: 'bg-brand-50 text-brand-700 ring-brand-100',
  unknown: 'bg-ink-50 text-ink-500 ring-ink-200',
};

/** Icon colour of the white chip on the dark deal card. */
const CHIP_ICON: Record<BuyAdviceState, string> = {
  buy: 'text-emerald-700',
  wait: 'text-amber-700',
  normal: 'text-brand-700',
  unknown: 'text-ink-500',
};

const REASON_ICON: Record<string, typeof Info> = {
  belowUsual: TrendingDown,
  falling: TrendingDown,
  aboveUsual: TrendingUp,
  rising: TrendingUp,
  routeRises: TrendingUp,
  nearDeparture: CalendarClock,
  daysLeft: CalendarClock,
  lowestSeen: Award,
  fewChecks: BarChart3,
  noPrices: BarChart3,
  nearUsual: Equal,
};

/** Compact badge. `chip` = solid white chip for the gradient deal card. */
export function BuyAdviceBadge({
  state,
  label,
  chip = false,
  large = false,
}: {
  state: BuyAdviceState;
  label: string;
  chip?: boolean;
  large?: boolean;
}) {
  const Icon = STATE_ICON[state];
  return (
    <span
      data-advice={state}
      className={`inline-flex w-fit items-center gap-1.5 rounded-full font-semibold whitespace-nowrap ring-1 ring-inset ${
        large ? 'px-3 py-1.5 text-base' : 'px-2.5 py-1 text-xs'
      } ${chip ? 'bg-white text-ink-900 ring-white' : TONE[state]}`}
    >
      <Icon
        aria-hidden
        className={`${large ? 'size-5' : 'size-3.5'} ${chip ? CHIP_ICON[state] : ''}`}
      />
      {label}
    </span>
  );
}

/**
 * Full panel (alert detail, trip flight card): badge + headline, up to 3 reasons, footnote,
 * disclaimer, "how we work it out", and the switch (passed in, client side).
 */
export function BuyAdvicePanel({
  t,
  view,
  paused = false,
  headingLevel = 'h2',
  switchSlot,
  className = '',
}: {
  t: Messages;
  view: AdviceView;
  paused?: boolean;
  headingLevel?: 'h2' | 'h3';
  switchSlot?: React.ReactNode;
  className?: string;
}) {
  const b = t.buyAdvice;
  const Heading = headingLevel;
  const [first, ...rest] = view.reasons;
  return (
    <section
      aria-labelledby="buy-advice-title"
      data-testid="buy-advice-panel"
      className={`rounded-[var(--radius-card)] bg-white p-5 shadow-soft ring-1 ring-ink-100 ${className}`}
    >
      <Heading
        id="buy-advice-title"
        className="text-xs font-semibold tracking-wide text-ink-500 uppercase"
      >
        {b.title}
      </Heading>
      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2">
        <BuyAdviceBadge state={view.state} label={view.label} large />
        {paused && <span className="text-sm font-medium text-ink-500">· {b.paused}</span>}
      </div>
      {first && <p className="mt-2 text-base font-semibold text-ink-900">{first.text}</p>}
      {rest.length > 0 && (
        <ul className="mt-2 space-y-1.5 text-sm text-ink-700">
          {rest.map((r) => {
            const Icon = REASON_ICON[r.code] ?? Info;
            return (
              <li key={r.code} className="flex items-start gap-2">
                <Icon aria-hidden className="mt-0.5 size-4 shrink-0 text-ink-500" />
                <span>{r.text}</span>
              </li>
            );
          })}
        </ul>
      )}
      <p className="mt-3 text-xs text-ink-500">{view.footnote}</p>
      <p className="mt-2 flex items-start gap-1.5 text-xs leading-relaxed text-ink-500">
        <Info aria-hidden className="mt-0.5 size-3.5 shrink-0" />
        {b.disclaimer}
      </p>
      <details className="group mt-2">
        <summary className="flex min-h-11 cursor-pointer list-none items-center gap-1.5 text-sm font-semibold text-brand-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 [&::-webkit-details-marker]:hidden">
          {b.howTitle}
          <ChevronDown aria-hidden className="size-4 transition-transform group-open:rotate-180" />
        </summary>
        <ul className="list-disc space-y-1 pb-2 pl-5 text-sm text-ink-700">
          {Object.values(b.how).map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      </details>
      {switchSlot && <div className="mt-1 border-t border-ink-100 pt-2">{switchSlot}</div>}
    </section>
  );
}

/** Advice could not be worked out: one muted line + retry; the rest of the page still renders. */
export function BuyAdviceError({
  t,
  className = '',
  headingLevel = 'h2',
}: {
  t: Messages;
  className?: string;
  headingLevel?: 'h2' | 'h3';
}) {
  const Heading = headingLevel;
  return (
    <section
      aria-labelledby="buy-advice-title"
      className={`rounded-[var(--radius-card)] bg-white p-5 shadow-soft ring-1 ring-ink-100 ${className}`}
    >
      <Heading
        id="buy-advice-title"
        className="text-xs font-semibold tracking-wide text-ink-500 uppercase"
      >
        {t.buyAdvice.title}
      </Heading>
      <p className="mt-2 flex items-center gap-1.5 text-sm text-ink-500">
        <AlertTriangle aria-hidden className="size-4" />
        {t.buyAdvice.error}
      </p>
      <div className="mt-3">
        <RetryButton label={t.weekend.retry} />
      </div>
    </section>
  );
}

/** Loading placeholder (badge + 2 lines). */
export function BuyAdviceSkeleton({ className = '' }: { className?: string }) {
  return (
    <div
      aria-busy="true"
      className={`animate-pulse rounded-[var(--radius-card)] bg-white p-5 shadow-soft ring-1 ring-ink-100 ${className}`}
    >
      <div className="h-3 w-28 rounded bg-ink-100" />
      <div className="mt-3 h-8 w-32 rounded-full bg-ink-100" />
      <div className="mt-3 h-4 w-3/4 rounded bg-ink-100" />
      <div className="mt-2 h-4 w-1/2 rounded bg-ink-100" />
    </div>
  );
}

/** Notice when no notification channel is connected (the switch still works). */
export function BuyAdviceNoChannel({ t, href }: { t: Messages; href: string }) {
  return (
    <p className="mb-2 flex flex-wrap items-start gap-2 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900 ring-1 ring-amber-200">
      <AlertTriangle aria-hidden className="mt-0.5 size-4 shrink-0" />
      <span>{t.trips.reminders.noChannel}</span>
      <Link href={href} className="font-semibold underline">
        {t.trips.reminders.channels}
      </Link>
    </p>
  );
}
