import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowRight, Map as MapIcon } from 'lucide-react';
import { CONTINENTS, flagEmoji } from '@travelapp/core';
import {
  format,
  formatDate,
  formatNumber,
  getMessages,
  isLocale,
  plural,
  regionName,
  type Locale,
} from '@travelapp/i18n';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import {
  CountryPicker,
  MapTop,
  TripPromptButtons,
  VisitedList,
} from '@/components/travel-map/map-ui';
import { TrackMapEvent } from '@/components/travel-map/track-map';
import { WorldMap } from '@/components/travel-map/world-map';
import { DisclosureRow } from '@/components/ui/disclosure';
import { InsetList, InsetRow } from '@/components/ui/inset-list';
import { buttonClass } from '@/components/ui/button';
import { getCurrentUser } from '@/lib/auth/session';
import { pageMetadata } from '@/lib/seo';
import { publicUrl } from '@/lib/travel-map/api';
import { travelMapData } from '@/lib/travel-map/data';
import { travelMapEnabled } from '@/lib/travel-map/flag';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/travel-map'>): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale) || !travelMapEnabled()) notFound();
  const tm = getMessages(locale).travelMap;
  // Personal page: never indexed, not in the sitemap.
  return pageMetadata(locale, {
    title: tm.title,
    description: tm.metaDescription,
    path: '/travel-map',
    index: false,
  });
}

function StatCell({ value, label, href }: { value: string; label: string; href?: string }) {
  const body = (
    <>
      <span className="block text-title-1 text-label tabular-nums">{value}</span>
      <span className="mt-0.5 block text-subhead text-secondary-label">{label}</span>
    </>
  );
  return (
    <div className="min-w-0 px-2 py-4 text-center sm:px-4">
      {href ? (
        <Link
          href={href}
          className="inline-flex min-h-11 flex-col items-center justify-center rounded-control px-1 text-subhead font-semibold text-tint underline-offset-2 hover:underline"
        >
          {label}
        </Link>
      ) : (
        body
      )}
    </div>
  );
}

export default async function TravelMapPage({ params }: PageProps<'/[locale]/travel-map'>) {
  const { locale: l } = await params;
  if (!isLocale(l) || !travelMapEnabled()) notFound();
  const locale = l as Locale;
  const t = getMessages(locale);
  const tm = t.travelMap;
  const user = await getCurrentUser().catch(() => null);
  const base = `/${locale}`;

  const shell = (children: React.ReactNode) => (
    <>
      <SiteHeader locale={locale} t={t} user={user} />
      <main id="main" className="mx-auto w-full max-w-3xl space-y-8 px-4 py-8 sm:px-6 sm:py-10">
        {children}
      </main>
      <SiteFooter t={t} locale={locale} />
    </>
  );

  if (!user) {
    return shell(
      <>
        <h1 className="text-large-title text-label lg:text-[2.5rem] lg:leading-[3rem]">
          {tm.title}
        </h1>
        <section className="overflow-hidden rounded-group bg-surface p-3 ring-1 ring-separator sm:p-5">
          <WorldMap visited={new Set()} />
        </section>
        <div className="flex flex-col gap-3 rounded-group bg-surface px-5 py-4 ring-1 ring-separator sm:flex-row sm:items-center sm:justify-between">
          <p className="flex items-center gap-3 text-body text-label">
            <MapIcon aria-hidden className="size-6 shrink-0 text-tint" />
            {tm.signedOut}
          </p>
          <Link
            href={`${base}/sign-in?${new URLSearchParams({ next: `${base}/travel-map` })}`}
            className={buttonClass()}
          >
            {t.nav.signIn} <ArrowRight aria-hidden className="size-4" />
          </Link>
        </div>
      </>,
    );
  }

  const d = await travelMapData(user, locale);
  const s = d.stats;
  const name = (code: string) => regionName(locale, code);
  const flagOf = new Map(d.countries.map((c) => [c.code, c.flag || flagEmoji(c.code)]));
  const slugOf = new Map(d.countries.map((c) => [c.code, c.slug]));
  const passportName = d.passport ? name(d.passport) : null;
  const visaLine =
    s.visaFree && passportName
      ? format(tm.card.visaFreeLine, {
          passport: passportName,
          seen: formatNumber(locale, s.visaFree.seen),
          total: formatNumber(locale, s.visaFree.total),
        })
      : null;
  const regions = CONTINENTS.map((key) => ({ key, name: tm.regions[key] }));
  const visitedRows = d.visited
    .map((v) => ({
      code: v.code,
      name: name(v.code),
      flag: flagOf.get(v.code) ?? flagEmoji(v.code),
      days: v.days,
      daysText: v.days === null ? null : plural(locale, tm.stats.daysCount, v.days),
    }))
    .sort((a, b) => a.name.localeCompare(b.name, locale));
  const pickerCountries = d.countries
    .map((c) => ({
      code: c.code,
      name: name(c.code),
      flag: c.flag || flagEmoji(c.code),
      region: c.region,
      home: c.code === d.passport,
    }))
    .sort((a, b) => a.name.localeCompare(b.name, locale));
  const monthOf = (iso: string) =>
    formatDate(locale, new Date(`${iso}T00:00:00Z`), {
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    });

  return shell(
    <>
      <div className="space-y-4">
        <MapTop
          title={tm.title}
          tm={tm}
          t={t}
          locale={locale}
          count={s.countries}
          visaLine={visaLine}
          hasName={!!user.displayName?.trim()}
          settings={{
            visibility: d.settings.visibility,
            options: d.settings.options,
            publicUrl:
              d.settings.visibility === 'public' ? publicUrl(locale, d.settings.publicId) : null,
            hasLink: d.settings.publicId !== null,
          }}
        />
      </div>

      <section aria-label={tm.stats.label}>
        <div className="grid grid-cols-3 divide-x divide-separator rounded-group bg-surface ring-1 ring-separator">
          <StatCell
            value={formatNumber(locale, s.countries)}
            label={plural(locale, tm.stats.countries, s.countries)}
          />
          <StatCell
            value={formatNumber(locale, s.days)}
            label={plural(locale, tm.stats.days, s.days)}
          />
          {s.visaFree ? (
            <StatCell
              value={format(tm.stats.seenOf, {
                seen: formatNumber(locale, s.visaFree.seen),
                total: formatNumber(locale, s.visaFree.total),
              })}
              label={tm.stats.visaFree}
            />
          ) : (
            <StatCell value="" label={tm.stats.pickPassport} href={`${base}/profile#passport`} />
          )}
        </div>
        <div className="mt-2 space-y-0.5 px-4 text-footnote text-secondary-label">
          {s.easyEntry ? (
            <p>
              {format(tm.stats.easyEntry, {
                seen: formatNumber(locale, s.easyEntry.seen),
                total: formatNumber(locale, s.easyEntry.total),
              })}
            </p>
          ) : null}
          {s.daysMissing > 0 ? <p>{plural(locale, tm.stats.daysMissing, s.daysMissing)}</p> : null}
        </div>
      </section>

      <section className="space-y-3">
        <div className="overflow-hidden rounded-group bg-surface p-3 ring-1 ring-separator sm:p-5">
          <WorldMap visited={new Set(s.codes)} home={d.passport} />
        </div>
        <p className="flex flex-wrap items-center gap-x-4 gap-y-1 px-1 text-footnote text-secondary-label">
          <span className="inline-flex items-center gap-1.5">
            <span aria-hidden className="size-3 rounded-sm bg-tint" /> {tm.map.legendVisited}
          </span>
          {d.passport ? (
            <span className="inline-flex items-center gap-1.5">
              <span aria-hidden className="size-3 rounded-sm bg-ink-400" /> {tm.map.legendHome}
            </span>
          ) : null}
        </p>
        {d.notOnMap.length > 0 ? (
          <p className="px-1 text-footnote text-secondary-label">
            {format(tm.map.notOnMap, { list: d.notOnMap.map(name).join(', ') })}
          </p>
        ) : null}
      </section>

      <div className="space-y-3">
        {s.countries === 0 ? (
          <p className="text-center text-body text-secondary-label">{tm.empty}</p>
        ) : null}
        <CountryPicker
          tm={tm}
          closeLabel={t.common.close}
          countries={pickerCountries}
          regions={regions}
          marked={s.codes}
        />
      </div>

      {visitedRows.length > 0 ? <VisitedList tm={tm} t={t} rows={visitedRows} /> : null}

      {d.suggestions.length > 0 ? (
        <section aria-labelledby="tm-trips">
          <h2 id="tm-trips" className="mb-2 px-1 text-title-2 text-label">
            {tm.trips.title}
          </h2>
          <ul className="divide-y divide-separator overflow-hidden rounded-group bg-surface ring-1 ring-separator">
            {d.suggestions.map((sg) => {
              const title =
                sg.kind === 'add'
                  ? format(tm.trips.row, { country: name(sg.code), month: monthOf(sg.startDate) })
                  : format(tm.trips.already, { country: name(sg.code) });
              return (
                <li
                  key={sg.tripId}
                  className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <span className="flex min-w-0 items-center gap-3">
                    <span aria-hidden className="text-3xl leading-none">
                      {flagOf.get(sg.code) ?? flagEmoji(sg.code)}
                    </span>
                    <span className="text-body text-label">{title}</span>
                  </span>
                  <TripPromptButtons
                    tm={tm}
                    row={{
                      tripId: sg.tripId,
                      title,
                      name: name(sg.code),
                      kind: sg.kind,
                      days: sg.days,
                    }}
                  />
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      {s.regions.length > 0 ? (
        <InsetList>
          <DisclosureRow
            title={tm.regions.title}
            heading="h2"
            value={plural(locale, tm.regions.count, s.regions.length)}
          >
            <ul className="space-y-3">
              {s.regions.map((r) => (
                <li key={r.region}>
                  <div className="flex items-baseline justify-between gap-3 text-body">
                    <span className="text-label">{tm.regions[r.region]}</span>
                    <span className="text-secondary-label tabular-nums">
                      {format(tm.stats.seenOf, { seen: r.seen, total: r.total })}
                    </span>
                  </div>
                  <div aria-hidden className="mt-1 h-1.5 overflow-hidden rounded-full bg-ink-100">
                    <div
                      className="h-full rounded-full bg-tint"
                      style={{ width: `${r.total ? Math.round((r.seen / r.total) * 100) : 0}%` }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          </DisclosureRow>
        </InsetList>
      ) : null}

      {s.nextVisaFree.length > 0 && passportName ? (
        <InsetList
          id="tm-next"
          title={tm.next.title}
          footer={format(tm.next.footnote, { passport: passportName })}
        >
          {s.nextVisaFree.map((code) => (
            <InsetRow
              key={code}
              href={`${base}/country/${slugOf.get(code) ?? code.toLowerCase()}`}
              flag={flagOf.get(code) ?? flagEmoji(code)}
              title={name(code)}
            />
          ))}
        </InsetList>
      ) : null}
      <TrackMapEvent event="travel_map_opened" />
    </>,
  );
}
