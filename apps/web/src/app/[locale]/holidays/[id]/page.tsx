import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { notFound } from 'next/navigation';
import { isHolidayVisaFilter } from '@travelapp/core';
import { format, getMessages, holidayRange, isLocale, type Locale } from '@travelapp/i18n';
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
import { getCurrentUser } from '@/lib/auth/session';
import { holidayOrigin, holidaysToday, publishedHoliday } from '@/lib/holidays';
import { pageMetadata, siteUrl } from '@/lib/seo';
import { getDestinations } from '@/lib/visa';

export const dynamic = 'force-dynamic';

const ID = /^[A-Za-z0-9_-]{1,64}$/;

async function load(l: string, id: string) {
  if (!isLocale(l) || !ID.test(id)) notFound();
  const period = await publishedHoliday(id);
  // Drafts and unknown ids: the localized 404 page.
  if (!period) notFound();
  return { locale: l as Locale, period };
}

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/holidays/[id]'>): Promise<Metadata> {
  const { locale: l, id } = await params;
  const { locale, period } = await load(l, id);
  const h = getMessages(locale).holidays;
  const name = periodName(locale, period);
  return pageMetadata(locale, {
    title: `${name} ${period.restStart.slice(0, 4)} — ${h.title}`,
    description: `${format(h.calendarDayLine, {
      name,
      range: holidayRange(locale, period.restStart, period.restEnd),
    })}. ${h.subtitle}`,
    path: `/holidays/${period.id}`,
  });
}

export default async function HolidayPage({
  params,
  searchParams,
}: PageProps<'/[locale]/holidays/[id]'>) {
  const { locale: l, id } = await params;
  const { locale, period: p } = await load(l, id);
  const sp = await searchParams;
  const visaRaw = typeof sp.visa === 'string' ? sp.visa : 'all';
  const visa = isHolidayVisaFilter(visaRaw) ? visaRaw : 'all';
  const t = getMessages(locale);
  const h = t.holidays;
  const user = await getCurrentUser().catch(() => null);
  const today = holidaysToday();
  const { text, status } = periodLine(h, locale, p, today);
  const name = periodName(locale, p);
  const path = `/${locale}/holidays/${p.id}`;
  const destinations = user
    ? await getDestinations(user.passports[0]?.countryCode ?? 'AZ', locale).catch(() => null)
    : null;
  const title = `${name} ${p.restStart.slice(0, 4)}`;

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
              name: h.title,
              item: `${siteUrl()}/${locale}/holidays`,
            },
            { '@type': 'ListItem', position: 2, name: title, item: `${siteUrl()}${path}` },
          ],
        }}
      />
      <SiteHeader locale={locale} t={t} user={user} />
      <main id="main" className="mx-auto w-full max-w-6xl px-4 pt-6 pb-20 sm:px-6 sm:pt-8">
        <nav aria-label="Breadcrumb" className="text-sm text-ink-500">
          <ol className="flex flex-wrap items-center gap-1.5">
            <li>
              <Link
                href={`/${locale}/holidays`}
                className="inline-flex min-h-11 items-center hover:underline"
              >
                {h.title}
              </Link>
            </li>
            <li aria-hidden>{'›'}</li>
            <li aria-current="page" className="font-medium text-ink-700">
              {title}
            </li>
          </ol>
        </nav>

        <header className="mt-2">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-large-title text-label lg:text-[2.5rem] lg:leading-[3rem] text-balance sm:text-4xl">
              {name}
            </h1>
            {p.lunar && <LunarTag t={h} />}
          </div>
          <p className="mt-2 text-lg text-ink-700">{text}</p>
        </header>

        <div className="mt-5 rounded-group bg-surface p-5 ring-1 ring-separator sm:p-6">
          <HolidayDayStrip t={h} locale={locale} period={p} />
          <div className="mt-4">
            <HolidayLegend t={h} />
          </div>
        </div>

        {user && (
          <div className="mt-5">
            <HolidayReminderBox t={t} locale={locale} userId={user.id} />
          </div>
        )}

        <section aria-label={h.allDeals} className="mt-6 space-y-3">
          {status === 'ok' &&
            (user ? (
              <Suspense fallback={<HolidayDealsSkeleton count={6} />}>
                <HolidayDeals
                  t={t}
                  locale={locale}
                  user={user}
                  period={p}
                  destinations={destinations}
                  mode="detail"
                  initialVisa={visa}
                  returnPath={path}
                />
              </Suspense>
            ) : (
              <SignInLine t={h} locale={locale} next={path} button />
            ))}
          <NoDealsLine
            t={h}
            locale={locale}
            status={status}
            period={p}
            origin={user ? holidayOrigin(user) : 'GYD'}
          />
        </section>
      </main>
      <SiteFooter t={t} locale={locale} />
    </>
  );
}
