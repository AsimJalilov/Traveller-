import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { notFound } from 'next/navigation';
import { ArrowRight, CalendarHeart } from 'lucide-react';
import { REQUEST_LIMITS, holidayDealEligible, upcomingHolidays } from '@travelapp/core';
import type { PublicHolidayPeriod } from '@travelapp/db';
import { format, getMessages, isLocale, type Locale, type Messages } from '@travelapp/i18n';
import { HolidayDayStrip, HolidayLegend } from '@/components/holidays/day-strip';
import { HolidayDeals, HolidayDealsSkeleton } from '@/components/holidays/holiday-deals';
import {
  LunarTag,
  NoDealsLine,
  SignInLine,
  periodLine,
  periodName,
} from '@/components/holidays/period-parts';
import { HolidayReminderBox } from '@/components/holidays/reminder-box';
import { JsonLd } from '@/components/json-ld';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { getCurrentUser, type AppUser } from '@/lib/auth/session';
import { holidayOrigin, holidaysEnabled, holidaysToday, publishedHolidays } from '@/lib/holidays';
import { clientIp, withinLimit } from '@/lib/rate-limit';
import { pageMetadata, siteUrl } from '@/lib/seo';
import { getDestinations, type Destination } from '@/lib/visa';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/holidays'>): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = getMessages(locale).holidays;
  return pageMetadata(locale, {
    title: t.metaTitle,
    description: t.metaDescription,
    path: '/holidays',
  });
}

function PeriodSection({
  t,
  locale,
  period: p,
  today,
  user,
  featured,
  destinations,
  allowed,
}: {
  t: Messages;
  locale: Locale;
  period: PublicHolidayPeriod;
  today: string;
  user: AppUser | null;
  featured: boolean;
  destinations: Destination[] | null;
  allowed: boolean;
}) {
  const h = t.holidays;
  const { text, status } = periodLine(h, locale, p, today);
  const headingId = `holiday-${p.id}`;
  const detail = `/${locale}/holidays/${p.id}`;
  return (
    <section
      aria-labelledby={headingId}
      className="rounded-[var(--radius-card)] bg-white p-5 shadow-soft ring-1 ring-ink-100 sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
        <h3 id={headingId} className="text-xl font-bold tracking-tight text-balance">
          {periodName(locale, p)}
        </h3>
        {p.lunar && <LunarTag t={h} />}
      </div>
      <p className="mt-1 text-ink-700">{text}</p>
      <div className="mt-4">
        <HolidayDayStrip t={h} locale={locale} period={p} />
      </div>
      <div className="mt-4 space-y-3">
        {status === 'ok' &&
          (user ? (
            <Suspense fallback={<HolidayDealsSkeleton />}>
              <HolidayDeals
                t={t}
                locale={locale}
                user={user}
                period={p}
                destinations={destinations}
                mode={featured ? 'featured' : 'compact'}
                returnPath={`/${locale}/holidays#${headingId}`}
                allowed={allowed}
              />
            </Suspense>
          ) : (
            <SignInLine t={h} locale={locale} next={`/${locale}/holidays`} />
          ))}
        <NoDealsLine
          t={h}
          locale={locale}
          status={status}
          period={p}
          origin={user ? holidayOrigin(user) : 'GYD'}
        />
      </div>
      <div className="mt-3 flex flex-wrap gap-x-5 border-t border-ink-100 pt-2">
        <Link
          href={detail}
          aria-label={format(h.detailsA11y, { name: periodName(locale, p) })}
          className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-brand-600 hover:underline focus-visible:outline-2 focus-visible:outline-brand-600"
        >
          {status === 'ok' && user ? h.allDeals : h.details}
          <ArrowRight aria-hidden className="size-4" />
        </Link>
      </div>
    </section>
  );
}

/** Public list of published rest periods; deals for signed-in users only (no provider calls for guests). */
export default async function HolidaysPage({ params }: PageProps<'/[locale]/holidays'>) {
  const { locale } = await params;
  if (!isLocale(locale) || !holidaysEnabled()) notFound();
  const t = getMessages(locale);
  const h = t.holidays;
  const user = await getCurrentUser().catch(() => null);
  const today = holidaysToday();
  const periods = upcomingHolidays(await publishedHolidays(), today);
  const destinations = user
    ? await getDestinations(user.passports[0]?.countryCode ?? 'AZ', locale).catch(() => null)
    : null;
  const featuredId = periods.find((p) => holidayDealEligible(p, today))?.id ?? null;
  // One request-limit count per page view, not per period.
  const allowed =
    !!user &&
    periods.some((p) => holidayDealEligible(p, today)) &&
    (await withinLimit(REQUEST_LIMITS.search, await clientIp()));
  const years = [...new Set(periods.map((p) => p.restStart.slice(0, 4)))];

  return (
    <>
      <JsonLd
        data={{
          '@context': 'https://schema.org',
          '@type': 'BreadcrumbList',
          itemListElement: [
            {
              '@type': 'ListItem',
              position: 1,
              name: t.airportGuide.home,
              item: `${siteUrl()}/${locale}`,
            },
            {
              '@type': 'ListItem',
              position: 2,
              name: h.title,
              item: `${siteUrl()}/${locale}/holidays`,
            },
          ],
        }}
      />
      <SiteHeader locale={locale} t={t} user={user} />
      <main id="main" className="mx-auto w-full max-w-6xl px-4 pt-8 pb-20 sm:px-6 sm:pt-10">
        <h1 className="flex items-start gap-3 text-3xl font-extrabold tracking-tight text-balance sm:text-4xl">
          <CalendarHeart aria-hidden className="mt-1 size-8 shrink-0 text-brand-600" />
          {h.title}
        </h1>
        <p className="mt-2 max-w-2xl text-ink-500">{h.subtitle}</p>

        <div className="mt-6 space-y-4">
          {user ? (
            <HolidayReminderBox t={t} locale={locale} userId={user.id} />
          ) : (
            periods.length > 0 && (
              <SignInLine t={h} locale={locale} next={`/${locale}/holidays`} button />
            )
          )}
          {periods.length > 0 && <HolidayLegend t={h} />}
        </div>

        {periods.length === 0 ? (
          <div className="mt-8 flex flex-col items-center gap-3 rounded-[var(--radius-card)] border-2 border-dashed border-ink-100 px-6 py-12 text-center">
            <CalendarHeart aria-hidden className="size-8 text-ink-500" />
            <p className="max-w-md text-ink-700">{h.empty}</p>
            <Link
              href={`/${locale}#weekend`}
              className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-brand-600 hover:underline"
            >
              {h.emptyNext}
              <ArrowRight aria-hidden className="size-4" />
            </Link>
          </div>
        ) : (
          years.map((year) => (
            <section key={year} aria-labelledby={`year-${year}`} className="mt-10">
              <h2 id={`year-${year}`} className="text-2xl font-bold tracking-tight">
                {year}
              </h2>
              <div className="mt-4 space-y-5">
                {periods
                  .filter((p) => p.restStart.startsWith(year))
                  .map((p) => (
                    <PeriodSection
                      key={p.id}
                      t={t}
                      locale={locale}
                      period={p}
                      today={today}
                      user={user}
                      featured={p.id === featuredId}
                      destinations={destinations}
                      allowed={allowed}
                    />
                  ))}
              </div>
            </section>
          ))
        )}
      </main>
      <SiteFooter t={t} locale={locale} />
    </>
  );
}
