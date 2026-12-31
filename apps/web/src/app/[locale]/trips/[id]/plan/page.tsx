import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { format, getMessages, isLocale, type Locale } from '@travelapp/i18n';
import { PlanBoard } from '@/components/plan/plan-board';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { PageHeader } from '@/components/ui/page-header';
import { requireUser } from '@/lib/auth/session';
import { loadTripTransit } from '@/lib/transit-trip';
import { loadPlanView, planAccess } from '@/lib/day-plan';
import { pageMetadata } from '@/lib/seo';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/trips/[id]/plan'>): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  return pageMetadata(locale, {
    title: getMessages(locale).dayPlan.title,
    path: '/trips',
    index: false,
  });
}

/** Gün-gün plan: trip owner and companions of the trip's shared expense list; others 404. */
export default async function TripPlanPage({
  params,
  searchParams,
}: PageProps<'/[locale]/trips/[id]/plan'>) {
  const { locale: l, id } = await params;
  if (!isLocale(l)) notFound();
  const locale = l as Locale;
  const user = await requireUser(locale, `/trips/${id}/plan`);
  const access = await planAccess(user.id, id);
  if (!access) notFound();
  const view = await loadPlanView(access, user.id, locale);
  const all = getMessages(locale);
  const t = all.dayPlan;
  const sp = await searchParams;
  const errorCode = typeof sp.error === 'string' ? sp.error : null;
  const errorText = errorCode
    ? format(t.errors[errorCode as keyof typeof t.errors] ?? t.errors.generic, {
        limit: errorCode === 'trip_full' ? view.limits.perTrip : view.limits.perDay,
      })
    : null;
  // Tranzit footnote on the first / last day (owner only: the check uses their passport).
  const transit = view.access === 'owner' ? await loadTripTransit(user, id, locale) : null;
  const travelNotes: Record<string, string[]> = {};
  if (transit && view.days.length) {
    const dayOf = (slice: number) =>
      String((slice === 0 ? view.days[0] : view.days[view.days.length - 1])?.day ?? '');
    for (const r of transit.view.rows)
      if (!r.skipped && r.layoverText && r.layoverMinutes !== null)
        (travelNotes[dayOf(r.slice)] ??= []).push(
          format(all.transit.plan.line, {
            airport: r.airport,
            layover: r.layoverText,
            verdict: r.verdictText,
          }),
        );
  }
  const back =
    view.access === 'owner'
      ? { href: `/${locale}/trips/${id}`, label: t.backTrip }
      : { href: `/${locale}/trips/${id}/expenses`, label: t.backExpenses };

  return (
    <>
      <SiteHeader locale={locale} t={all} user={user} />
      <main id="main" className="mx-auto max-w-3xl px-4 py-6 pb-28 sm:px-6 sm:py-10">
        <Link
          href={back.href}
          className="-ml-3 inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-subhead font-medium text-tint hover:bg-tint-soft"
        >
          <ArrowLeft className="size-4" aria-hidden /> {back.label}
        </Link>
        <div className="mt-2">
          <PageHeader
            title={t.title}
            subtitle={`${view.trip.flag} ${view.trip.name} · ${view.trip.range}`}
          />
        </div>
        {view.access === 'member' && view.canEdit ? (
          <p className="mt-2 text-subhead text-secondary-label">{t.shared}</p>
        ) : null}
        {!view.canEdit ? (
          <p
            role="status"
            className="mt-3 rounded-control bg-amber-50 px-3 py-2 text-subhead text-amber-800 ring-1 ring-amber-200"
          >
            {t.readOnly}
          </p>
        ) : null}
        {errorText ? (
          <p role="alert" className="mt-3 text-subhead font-medium text-destructive">
            {errorText}
          </p>
        ) : null}
        <PlanBoard view={view} t={t} locale={locale} travelNotes={travelNotes} />
        <p className="mt-8 px-1 text-footnote text-secondary-label">{t.privacy}</p>
      </main>
      <SiteFooter t={all} locale={locale} />
    </>
  );
}
