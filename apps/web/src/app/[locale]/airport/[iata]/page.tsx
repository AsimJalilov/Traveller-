import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, ExternalLink, Plane } from 'lucide-react';
import { IATA_CODE, flagEmoji } from '@travelapp/core';
import { format, getMessages, isLocale, regionName, type Locale } from '@travelapp/i18n';
import {
  AirportMapFor,
  MapsLink,
  TransitLine,
  TransportRow,
  directionsUrl,
} from '@/components/airports/airport-card';
import { LiveRoutes } from '@/components/airports/live-routes';
import { JsonLd } from '@/components/json-ld';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { airportPage, transitTitle } from '@/lib/airports';
import { getCurrentUser } from '@/lib/auth/session';
import { liveRoutesEnabled } from '@/lib/live-routes';
import { mapsEmbedKey } from '@/lib/maps-embed';
import { pageMetadata, siteUrl } from '@/lib/seo';

export const dynamic = 'force-dynamic';

const card = 'rounded-group bg-surface p-6 ring-1 ring-separator sm:p-8';

async function load(l: string, iata: string) {
  if (!isLocale(l)) notFound();
  const locale = l as Locale;
  const code = iata.toUpperCase();
  if (!IATA_CODE.test(code)) notFound();
  const user = await getCurrentUser().catch(() => null);
  const passport = user?.passports[0]?.countryCode ?? 'AZ';
  const page = await airportPage(code, {
    locale,
    passportCountry: passport,
    userCurrency: user?.currency ?? null,
  });
  // Drafts and unknown codes: the localized 404 page.
  if (!page) notFound();
  return { locale, user, passport, ...page };
}

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/airport/[iata]'>): Promise<Metadata> {
  const { locale: l, iata } = await params;
  const { locale, card: a } = await load(l, iata);
  const t = getMessages(locale).airportGuide;
  return pageMetadata(locale, {
    title: format(t.pageTitle, { name: a.name, code: a.code }),
    description: format(t.metaDescription, { name: a.name }),
    path: `/airport/${a.code.toLowerCase()}`,
  });
}

/** Public airport guide (published snapshot only): transit line, transport, terminals, links. */
export default async function AirportPage({
  params,
  searchParams,
}: PageProps<'/[locale]/airport/[iata]'>) {
  const { locale: l, iata } = await params;
  const { locale, user, passport, card: a } = await load(l, iata);
  const sp = await searchParams;
  const tripId = typeof sp.trip === 'string' && /^[a-z0-9]{8,40}$/.test(sp.trip) ? sp.trip : null;
  const m = getMessages(locale);
  const t = m.airportGuide;
  const path = `/airport/${a.code.toLowerCase()}`;
  const ruleSource = a.transit.kind === 'unknown' ? null : a.transit.sourceUrl;
  const mapsKey = mapsEmbedKey();
  const live = liveRoutesEnabled();

  return (
    <>
      <JsonLd
        data={{
          '@context': 'https://schema.org',
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: t.home, item: `${siteUrl()}/${locale}` },
            {
              '@type': 'ListItem',
              position: 2,
              name: a.name,
              item: `${siteUrl()}/${locale}${path}`,
            },
          ],
        }}
      />
      <SiteHeader locale={locale} t={m} user={user} />
      <main id="main" className="mx-auto max-w-3xl px-4 py-8 sm:px-6 sm:py-12">
        <nav aria-label="Breadcrumb" className="text-sm text-ink-500">
          <ol className="flex flex-wrap items-center gap-1.5">
            <li>
              <Link
                href={`/${locale}`}
                className="inline-flex min-h-11 items-center hover:underline"
              >
                {t.home}
              </Link>
            </li>
            <li aria-hidden>{'/'}</li>
            <li aria-current="page" className="font-medium text-ink-700">
              {a.name}
            </li>
          </ol>
        </nav>
        {tripId && (
          <Link
            href={`/${locale}/trips/${tripId}`}
            className="-ml-3 inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-sm font-medium text-ink-500 hover:bg-surface hover:text-ink-900"
          >
            <ArrowLeft className="size-4" aria-hidden /> {t.backToTrip}
          </Link>
        )}

        <header className={`${card} mt-2`}>
          <h1 className="flex items-start gap-3 text-large-title text-label lg:text-[2.5rem] lg:leading-[3rem] text-balance">
            <Plane aria-hidden className="mt-1.5 size-7 shrink-0 text-brand-600" />
            {format(t.pageTitle, { name: a.name, code: a.code })}
          </h1>
          <p className="mt-2 text-ink-500">
            {a.city ? `${a.city}, ` : ''}
            <span aria-hidden>{flagEmoji(a.countryCode)} </span>
            {regionName(locale, a.countryCode)}
          </p>
        </header>

        <div className="mt-6 space-y-6">
          <section aria-labelledby="transit-title" className={card}>
            <h2 id="transit-title" className="mb-4 text-lg font-bold">
              {transitTitle(locale, passport)}
            </h2>
            <TransitLine t={t} line={a.transit} officialUrl={a.officialUrl} cityNote={a.cityNote} />
            {!user && (
              <Link
                href={`/${locale}/sign-in?next=${encodeURIComponent(`/${locale}/profile`)}`}
                className="mt-2 inline-flex min-h-11 items-center text-sm font-semibold text-brand-600 hover:underline"
              >
                {t.otherPassport}
              </Link>
            )}
          </section>

          {(a.transport.length > 0 || directionsUrl(t, a) || a.city) && (
            <section aria-labelledby="to-city-title" className={card}>
              <h2 id="to-city-title" className="text-lg font-bold">
                {t.toCity}
              </h2>
              {a.transport.length > 0 && (
                <ul className="mt-2 divide-y divide-ink-100">
                  {a.transport.map((row, i) => (
                    <TransportRow key={i} t={t} row={row} full />
                  ))}
                </ul>
              )}
              {mapsKey && (
                <div className="mt-4">
                  <AirportMapFor t={t} airport={a} mapsKey={mapsKey} locale={locale} />
                </div>
              )}
              {directionsUrl(t, a) && (
                <div
                  className={`text-sm ${mapsKey ? 'mt-1' : 'mt-3 border-t border-ink-100 pt-2'}`}
                >
                  <MapsLink t={t} airport={a} />
                  <p className="text-xs text-ink-500">{t.mapsHint}</p>
                </div>
              )}
              {live && a.city && (
                <div className="mt-3">
                  <LiveRoutes g={t} code={a.code} locale={locale} auto />
                </div>
              )}
            </section>
          )}

          {a.terminals && (
            <section aria-labelledby="terminals-title" className={card}>
              <h2 id="terminals-title" className="text-lg font-bold">
                {t.terminals}
              </h2>
              <p className="mt-3 text-sm whitespace-pre-line text-ink-700">{a.terminals}</p>
            </section>
          )}

          {(a.officialUrl || ruleSource) && (
            <section aria-labelledby="links-title" className={card}>
              <h2 id="links-title" className="text-lg font-bold">
                {t.links}
              </h2>
              <ul className="mt-2">
                {[
                  a.officialUrl ? { href: a.officialUrl, label: t.linkOfficial } : null,
                  ruleSource ? { href: ruleSource, label: t.linkTransit } : null,
                ]
                  .filter((x) => x !== null)
                  .map((x) => (
                    <li key={x.href}>
                      <a
                        href={x.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-brand-600 hover:underline"
                      >
                        <ExternalLink aria-hidden className="size-4" />
                        {x.label}
                        <span className="sr-only"> {t.newWindow}</span>
                      </a>
                    </li>
                  ))}
              </ul>
            </section>
          )}
        </div>
      </main>
      <SiteFooter t={m} locale={locale} />
    </>
  );
}
