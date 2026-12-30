import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { cardModel } from '@travelapp/core';
import {
  format,
  formatNumber,
  getMessages,
  isLocale,
  plural,
  regionName,
  type Locale,
} from '@travelapp/i18n';
import { BrandLogo } from '@/components/brand-logo';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { TrackMapEvent } from '@/components/travel-map/track-map';
import { WorldMap } from '@/components/travel-map/world-map';
import { buttonClass } from '@/components/ui/button';
import { getCurrentUser } from '@/lib/auth/session';
import { siteUrl } from '@/lib/seo';
import { cardName } from '@/lib/travel-map/card';
import { mapView } from '@/lib/travel-map/data';
import { lookupPublicMap } from '@/lib/travel-map/public';
import Link from 'next/link';

export const dynamic = 'force-dynamic';

type Props = PageProps<'/[locale]/map/[publicId]'>;

/**
 * A public travel map, reached only by its link (no directory, no search). Shows only the
 * fields the owner chose; private / unknown / replaced links are the localized 404 (the same
 * for all). noindex + nofollow, no-referrer and no-store (headers in next.config.ts).
 */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, publicId } = await params;
  if (!isLocale(locale)) notFound();
  const found = await lookupPublicMap(publicId);
  if (found.kind !== 'ok') notFound();
  const tm = getMessages(locale).travelMap;
  const name = found.owner.options.name ? found.owner.displayName?.trim() : '';
  const title = name ? format(tm.public.titleNamed, { name }) : tm.public.title;
  const image = `${siteUrl()}/map/${publicId}/card.png?locale=${locale}`;
  return {
    title,
    description: tm.public.ctaBody,
    robots: { index: false, follow: false },
    referrer: 'no-referrer',
    openGraph: {
      title,
      description: tm.public.ctaBody,
      siteName: 'TravelApp',
      type: 'website',
      images: [{ url: image, width: 1080, height: 1080, alt: title }],
    },
    twitter: { card: 'summary_large_image', title, images: [image] },
  };
}

export default async function PublicMapPage({ params }: Props) {
  const { locale: l, publicId } = await params;
  if (!isLocale(l)) notFound();
  const locale = l as Locale;
  const found = await lookupPublicMap(publicId);
  if (found.kind !== 'ok') notFound();
  const t = getMessages(locale);
  const tm = t.travelMap;
  const [user, view] = await Promise.all([
    getCurrentUser().catch(() => null),
    mapView(found.owner, locale),
  ]);
  const model = cardModel(view, cardName(locale), locale);
  const title = model.name ? format(tm.public.titleNamed, { name: model.name }) : tm.public.title;
  const next = `/${locale}/travel-map`;
  const cta = user ? next : `/${locale}/sign-in?${new URLSearchParams({ next, from: 'map' })}`;
  const allNames = view.names?.map(cardName(locale)).sort((a, b) => a.localeCompare(b, locale));

  return (
    <>
      <SiteHeader locale={locale} t={t} user={user} />
      <main id="main" className="mx-auto w-full max-w-3xl space-y-6 px-4 py-8 sm:px-6 sm:py-12">
        <BrandLogo height={40} />
        <h1 className="text-large-title text-label lg:text-[2.5rem] lg:leading-[3rem]">{title}</h1>
        <section className="overflow-hidden rounded-group bg-surface p-3 ring-1 ring-separator sm:p-5">
          <WorldMap visited={new Set(view.codes)} />
        </section>
        <section aria-label={tm.stats.label} className="space-y-1">
          <p className="text-title-2 text-label">
            <span className="text-tint">{formatNumber(locale, model.countries)}</span>{' '}
            {plural(locale, tm.stats.countries, model.countries)}
          </p>
          {model.days !== undefined ? (
            <p className="text-body text-label">{plural(locale, tm.stats.daysCount, model.days)}</p>
          ) : null}
          {model.visaFree ? (
            <p className="text-body text-label">
              {format(tm.card.visaFreeLine, {
                passport: regionName(locale, model.visaFree.passport),
                seen: formatNumber(locale, model.visaFree.seen),
                total: formatNumber(locale, model.visaFree.total),
              })}
            </p>
          ) : null}
        </section>
        {allNames && allNames.length > 0 ? (
          <ul className="flex flex-wrap gap-2" aria-label={t.travelMap.options.names}>
            {allNames.map((n) => (
              <li
                key={n}
                className="rounded-pill bg-surface px-3 py-1.5 text-subhead text-label ring-1 ring-separator"
              >
                {n}
              </li>
            ))}
          </ul>
        ) : null}
        <section className="rounded-group bg-tint-soft p-5 sm:p-6">
          <p className="text-body text-label">{tm.public.ctaBody}</p>
          <Link href={cta} className={`${buttonClass({ size: 'lg' })} mt-4`}>
            {tm.public.cta}
          </Link>
        </section>
        <TrackMapEvent event="travel_map_public_viewed" />
      </main>
      <SiteFooter t={t} locale={locale} />
    </>
  );
}
