import Link from 'next/link';
import { alpha2ToNumeric } from 'i18n-iso-countries';
import { VISA_TYPES, matchesVisaFilter, type VisaFilter } from '@travelapp/core';
import {
  format,
  formatDaysAgo,
  plural,
  regionName,
  type Locale,
  type Messages,
} from '@travelapp/i18n';
import { MAP_COUNTRY_IDS } from '@/lib/geo/world';
import { VISA_FILTERS, type Destination } from '@/lib/visa';
import { VISA_FILL } from '@/lib/visa-colors';
import { VisaMap, type MapCountry } from './visa-map';

export function MapSection({
  t,
  locale,
  passport,
  destinations,
  filter,
}: {
  t: Messages;
  locale: Locale;
  passport: string;
  destinations: Destination[];
  filter: VisaFilter;
}) {
  const countries: Record<string, MapCountry> = {};
  for (const d of destinations) {
    if (!d.numericId) continue;
    countries[d.numericId] = {
      code: d.code,
      name: d.name,
      flag: d.flag,
      type: d.type,
      matches: matchesVisaFilter(d.type, filter),
      maxStayLabel: d.maxStayDays ? plural(locale, t.destinations.maxStay, d.maxStayDays) : null,
      freshnessLabel:
        d.freshness.status === 'fresh'
          ? format(t.freshness.fresh, { when: formatDaysAgo(locale, d.freshness.ageDays) })
          : t.freshness.needsReview,
      stale: d.freshness.status === 'needs_review',
      sourceUrl: d.sourceUrl,
      sourceLabel: format(t.destinations.sourceLabel, { name: d.name }),
      href: `/${locale}/country/${d.slug}`,
    };
  }
  const passportName = regionName(locale, passport);
  const hiddenOnMap = destinations.some(
    (d) => matchesVisaFilter(d.type, filter) && d.numericId && !MAP_COUNTRY_IDS.has(d.numericId),
  );

  return (
    <section id="map" className="mx-auto max-w-6xl scroll-mt-20 px-4 pt-14 sm:px-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">{t.map.title}</h2>
          <p className="mt-1.5 text-ink-500">
            {format(t.map.subtitle, { passport: passportName })}
          </p>
        </div>
        <nav
          aria-label={t.map.filterLabel}
          className="inline-flex shrink-0 rounded-2xl bg-white p-1 shadow-soft ring-1 ring-ink-100"
        >
          {VISA_FILTERS.map((f) => (
            <Link
              key={f}
              href={`/${locale}?visa=${f}#map`}
              scroll={false}
              aria-current={f === filter ? 'true' : undefined}
              className="rounded-xl px-3.5 py-2 text-sm font-semibold text-ink-500 transition hover:text-ink-900 aria-[current]:bg-ink-900 aria-[current]:text-white"
            >
              {t.map.filters[f]}
            </Link>
          ))}
        </nav>
      </div>

      <div className="mt-6">
        <VisaMap
          countries={countries}
          homeId={alpha2ToNumeric(passport) ?? null}
          homeName={passportName}
          t={t.map}
          visaTypes={t.visaType}
          detailsLabel={t.country.details}
        />
      </div>

      <ul
        aria-label={t.map.legend}
        className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-sm text-ink-700"
      >
        {VISA_TYPES.filter((v) => matchesVisaFilter(v, filter)).map((v) => (
          <li key={v} className="flex items-center gap-2">
            <span
              aria-hidden
              className="size-3 rounded-full"
              style={{ background: VISA_FILL[v] }}
            />
            {t.visaType[v]}
          </li>
        ))}
        <li className="flex items-center gap-2">
          <span aria-hidden className="size-3 rounded-full bg-ink-700" />
          {t.map.yourCountry}
        </li>
        <li className="flex items-center gap-2 text-ink-500">
          <span aria-hidden className="size-3 rounded-full bg-[#dfe5ee]" />
          {t.map.noData}
        </li>
      </ul>
      {hiddenOnMap && <p className="mt-2 text-xs text-ink-500">{t.map.smallCountries}</p>}
    </section>
  );
}
