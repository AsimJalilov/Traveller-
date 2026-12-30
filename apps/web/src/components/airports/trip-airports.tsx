import Link from 'next/link';
import { Plane, Plus } from 'lucide-react';
import type { Locale, Messages } from '@travelapp/i18n';
import type { TripAirportsView } from '@/lib/airports';
import { RetryButton } from '@/components/retry-button';
import { DisclosureSummary } from '@/components/ui/disclosure';
import { AirportCard } from './airport-card';

/**
 * "Hava limanları" on the trip page: published airports in journey order (departure → changes
 * → arrival). Hidden when nothing is published and no change airport can be picked.
 */
export function TripAirportsSection({
  t,
  locale,
  tripId,
  view,
  hasTransits,
  card,
  mapsEmbedKey = null,
  liveRoutes = false,
  collapsible = false,
}: {
  /** Trip page "Səfər üçün": a closed row (`<li>`) of an inset list; content stays in the HTML. */
  collapsible?: boolean;
  t: Messages['airportGuide'];
  locale: Locale;
  tripId: string;
  view: TripAirportsView;
  hasTransits: boolean;
  card: string;
  /** Browser key for the free Maps Embed API map (null: link only). */
  mapsEmbedKey?: string | null;
  /** The "Canlı marşrutlar" block is enabled (off by default). */
  liveRoutes?: boolean;
}) {
  const edit = `/${locale}/trips/${tripId}/edit#airports`;
  if (!view.error && view.cards.length === 0 && !view.transitPickable) return null;
  const pickLink = (
    <Link
      href={edit}
      className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-brand-600 hover:underline"
    >
      <Plus aria-hidden className="size-4" />
      {t.pickTransit}
    </Link>
  );
  const list = view.error ? (
    <div className="flex flex-wrap items-center gap-3 text-sm text-ink-700">
      <p>{t.loadError}</p>
      <RetryButton label={t.retry} />
    </div>
  ) : (
    <div className="space-y-3">
      {view.cards.map((a) => (
        <AirportCard
          key={a.code}
          t={t}
          airport={a}
          variant="compact"
          locale={locale}
          mapsEmbedKey={mapsEmbedKey}
          liveRoutes={liveRoutes}
          moreHref={`/${locale}/airport/${a.code.toLowerCase()}?trip=${tripId}`}
        />
      ))}
      {view.arrivalChoice && (
        <Link
          href={edit}
          className="inline-flex min-h-11 items-center text-sm text-ink-500 underline-offset-2 hover:underline"
        >
          {t.pickArrival}
        </Link>
      )}
      {(view.transitPickable || hasTransits) && (
        <div className="flex flex-wrap gap-x-4">
          {view.transitPickable && pickLink}
          {hasTransits && (
            <Link
              href={edit}
              className="inline-flex min-h-11 items-center text-sm font-semibold text-brand-600 hover:underline"
            >
              {t.change}
            </Link>
          )}
        </div>
      )}
    </div>
  );
  if (collapsible)
    return (
      <li id="airports" className="scroll-mt-20" data-testid="trip-airports">
        <details className="group/disclosure">
          <DisclosureSummary
            icon={<Plane className="size-[1.125rem]" aria-hidden />}
            title={t.sectionTitle}
            heading="h3"
            value={view.cards.map((a) => a.code).join(' · ') || undefined}
          />
          <div className="px-4 pt-1 pb-4">{list}</div>
        </details>
      </li>
    );
  if (!view.error && view.cards.length === 0)
    return (
      <section aria-label={t.sectionTitle} className={`${card} !py-3`} data-testid="trip-airports">
        {pickLink}
      </section>
    );
  return (
    <section aria-labelledby="airports-title" className={card} data-testid="trip-airports">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="airports-title" className="flex items-center gap-2 text-lg font-bold">
          <span aria-hidden className="text-brand-600">
            <Plane className="size-5" />
          </span>
          {t.sectionTitle}
        </h2>
        {hasTransits && (
          <Link
            href={edit}
            className="inline-flex min-h-11 items-center text-sm font-semibold text-brand-600 hover:underline"
          >
            {t.change}
          </Link>
        )}
      </div>
      {view.error ? (
        <div className="mt-4 flex flex-wrap items-center gap-3 text-sm text-ink-700">
          <p>{t.loadError}</p>
          <RetryButton label={t.retry} />
        </div>
      ) : (
        <div className="mt-4 space-y-3">
          {view.cards.map((a) => (
            <AirportCard
              key={a.code}
              t={t}
              airport={a}
              variant="compact"
              locale={locale}
              mapsEmbedKey={mapsEmbedKey}
              liveRoutes={liveRoutes}
              moreHref={`/${locale}/airport/${a.code.toLowerCase()}?trip=${tripId}`}
            />
          ))}
          {view.arrivalChoice && (
            <Link
              href={edit}
              className="inline-flex min-h-11 items-center text-sm text-ink-500 underline-offset-2 hover:underline"
            >
              {t.pickArrival}
            </Link>
          )}
          {view.transitPickable && <div>{pickLink}</div>}
        </div>
      )}
    </section>
  );
}
