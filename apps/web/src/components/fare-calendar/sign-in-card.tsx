import Link from 'next/link';
import { ArrowRight, CalendarDays } from 'lucide-react';
import type { Locale, Messages } from '@travelapp/i18n';

/** Signed-out calendar: one line and a sign-in link back here. No prices are loaded. */
export function FareCalendarSignIn({
  t,
  locale,
  next,
}: {
  t: Messages;
  locale: Locale;
  /** Path (with query) to return to after sign-in. */
  next: string;
}) {
  return (
    <div className="mt-6 flex flex-col gap-3 rounded-[var(--radius-card)] bg-white px-5 py-4 shadow-soft ring-1 ring-ink-100 sm:flex-row sm:items-center sm:justify-between">
      <p className="flex items-center gap-3 font-medium text-ink-700">
        <CalendarDays aria-hidden className="size-6 shrink-0 text-brand-600" />
        {t.calendar.signInPrompt}
      </p>
      <Link
        href={`/${locale}/sign-in?${new URLSearchParams({ next })}`}
        className="inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
      >
        {t.calendar.signIn}
        <ArrowRight aria-hidden className="size-4" />
      </Link>
    </div>
  );
}
