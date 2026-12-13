import Link from 'next/link';
import { BadgeCheck, CalendarDays, Plus, Users, Wallet, Star } from 'lucide-react';
import { flagEmoji } from '@travelapp/core';
import {
  format,
  formatDate,
  formatMoney,
  plural,
  regionName,
  type Locale,
  type Messages,
} from '@travelapp/i18n';

type B = Messages['buddy'];

/** "12–19 May 2027", or across months/years when needed. */
export function tripDates(locale: Locale, start: Date, end: Date) {
  const sameYear = start.getUTCFullYear() === end.getUTCFullYear();
  const from = formatDate(
    locale,
    start,
    sameYear
      ? { day: 'numeric', month: 'short' }
      : { day: 'numeric', month: 'short', year: 'numeric' },
  );
  return `${from} – ${formatDate(locale, end, { day: 'numeric', month: 'short', year: 'numeric' })}`;
}

export function BuddyTabs({
  locale,
  t,
  current,
}: {
  locale: Locale;
  t: B;
  current: 'browse' | 'mine' | 'verify';
}) {
  const tabs = [
    { key: 'browse', href: `/${locale}/buddy`, label: t.nav.browse },
    { key: 'mine', href: `/${locale}/buddy/mine`, label: t.nav.mine },
    { key: 'verify', href: `/${locale}/buddy/verify`, label: t.nav.verify },
  ] as const;
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <nav
        aria-label={t.title}
        className="flex gap-1 rounded-full bg-ink-50 p-1 ring-1 ring-ink-100"
      >
        {tabs.map((tab) => (
          <Link
            key={tab.key}
            href={tab.href}
            aria-current={current === tab.key ? 'page' : undefined}
            className={`rounded-full px-3.5 py-1.5 text-sm font-medium ${current === tab.key ? 'bg-white text-ink-900 shadow-soft ring-1 ring-ink-100' : 'text-ink-600 hover:text-ink-900'}`}
          >
            {tab.label}
          </Link>
        ))}
      </nav>
      <Link
        href={`/${locale}/buddy/plans/new`}
        className="inline-flex items-center gap-1.5 rounded-full bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700"
      >
        <Plus className="size-4" aria-hidden /> {t.nav.new}
      </Link>
    </div>
  );
}

export interface PlanCardData {
  id: string;
  destinationCode: string;
  city: string | null;
  startDate: Date;
  endDate: Date;
  spots: number;
  budgetUsd: number | null;
  description: string;
  owner: { displayName: string | null; createdAt: Date };
  _count: { requests: number };
}

export function PlanCard({
  plan,
  locale,
  t,
  rating,
}: {
  plan: PlanCardData;
  locale: Locale;
  t: B;
  rating?: string | null;
}) {
  const left = Math.max(0, plan.spots - plan._count.requests);
  const place = plan.city
    ? `${plan.city}, ${regionName(locale, plan.destinationCode)}`
    : regionName(locale, plan.destinationCode);
  return (
    <li>
      <Link
        href={`/${locale}/buddy/plans/${plan.id}`}
        className="group flex h-full flex-col gap-3 rounded-2xl bg-white p-5 shadow-soft ring-1 ring-ink-100 transition hover:-translate-y-0.5 hover:shadow-lift focus-visible:outline-2 focus-visible:outline-brand-600"
      >
        <div className="flex items-start justify-between gap-3">
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            <span aria-hidden>{flagEmoji(plan.destinationCode)}</span>
            <span className="min-w-0 break-words">{place}</span>
          </h2>
          <span className="shrink-0 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800 ring-1 ring-emerald-200">
            {plural(locale, t.plans.spotsLeft, left)}
          </span>
        </div>
        <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-ink-600">
          <span className="inline-flex items-center gap-1.5">
            <CalendarDays className="size-4 text-ink-400" aria-hidden />
            {tripDates(locale, plan.startDate, plan.endDate)}
          </span>
          {plan.budgetUsd !== null && (
            <span className="inline-flex items-center gap-1.5">
              <Wallet className="size-4 text-ink-400" aria-hidden />
              {format(t.plans.budget, { amount: formatMoney(locale, plan.budgetUsd * 100, 'USD') })}
            </span>
          )}
        </p>
        <p className="line-clamp-3 text-sm text-ink-700">{plan.description}</p>
        <p className="mt-auto flex items-center gap-2 border-t border-ink-100 pt-3 text-sm">
          <span className="grid size-7 place-items-center rounded-full bg-brand-50 text-xs font-bold text-brand-700">
            {(plan.owner.displayName ?? '?').slice(0, 1).toUpperCase()}
          </span>
          <span className="font-medium">{plan.owner.displayName}</span>
          <BadgeCheck className="size-4 text-emerald-600" aria-label={t.plans.verified} />
          {rating && (
            <span className="ml-auto inline-flex items-center gap-1 text-xs font-semibold text-amber-700">
              <Star className="size-3.5 fill-amber-400 text-amber-500" aria-hidden />
              {rating}
            </span>
          )}
        </p>
      </Link>
    </li>
  );
}

export function SafetyNote({ t }: { t: B }) {
  return (
    <p className="flex items-start gap-2 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900 ring-1 ring-amber-200">
      <Users className="mt-0.5 size-4 shrink-0" aria-hidden />
      {t.plans.safety}
    </p>
  );
}
