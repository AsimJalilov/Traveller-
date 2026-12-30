import { Clock, ExternalLink, Info, Map as MapIcon, Star } from 'lucide-react';
import {
  format,
  formatMoney,
  formatNumber,
  getMessages,
  plural,
  type Locale,
} from '@travelapp/i18n';
import { RetryButton } from '@/components/retry-button';
import { getTourOffers, type TourView } from '@/lib/tours';
import { OfferCard, OfferLink, OfferSection } from './offer-card';

function TourCard({ o, locale }: { o: TourView; locale: Locale }) {
  const l = getMessages(locale).tours;
  const price = formatMoney(locale, o.priceCents, o.currency);
  return (
    <OfferCard>
      {/* Partner text: its language is unknown, so it is not marked as the UI language. */}
      <h3 lang="" title={o.title} className="line-clamp-3 font-semibold text-ink-900">
        {o.title}
      </h3>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-ink-700">
        {o.durationHours !== null && (
          <span className="inline-flex items-center gap-1">
            <Clock className="size-4 text-ink-500" aria-hidden />
            {format(l.duration, { hours: formatNumber(locale, o.durationHours) })}
          </span>
        )}
        {o.rating !== null && (
          <span className="inline-flex items-center gap-1">
            <Star className="size-4 text-ink-500" aria-hidden />
            {format(l.rating, { rating: formatNumber(locale, o.rating) })}
            {o.reviewCount !== null && ` (${plural(locale, l.reviews, o.reviewCount)})`}
          </span>
        )}
      </div>
      <div className="mt-auto flex flex-col gap-2">
        <span className="text-lg font-bold whitespace-nowrap tabular-nums">
          {format(o.approx ? l.fromApprox : l.from, { price })}
        </span>
        <OfferLink
          href={o.href}
          kind="secondary"
          title={l.sponsored}
          ariaLabel={format(l.openAria, { title: o.title })}
        >
          {l.open}
          <ExternalLink className="size-3.5" aria-hidden />
        </OfferLink>
      </div>
    </OfferCard>
  );
}

/** Up to 3 tours from international partners (server-rendered, streamed by the page). */
export async function ToursSection({
  locale,
  countryCode,
  currency,
  stacked = false,
  collapsible = false,
  className = '',
}: {
  locale: Locale;
  countryCode: string;
  currency: string | null | undefined;
  stacked?: boolean;
  /** Country page: closed row with the cheapest tour's price. */
  collapsible?: boolean;
  className?: string;
}) {
  const l = getMessages(locale).tours;
  const offers = await getTourOffers(countryCode, currency);
  const cheapest = offers?.tours.reduce<TourView | null>(
    (best, o) => (!best || o.priceCents < best.priceCents ? o : best),
    null,
  );
  return (
    <OfferSection
      id="tours"
      icon={MapIcon}
      iconClassName="bg-sky-50 text-sky-700"
      title={l.title}
      subtitle={l.subtitle}
      className={className}
      collapsible={
        collapsible
          ? {
              value: cheapest
                ? format(cheapest.approx ? l.fromApprox : l.from, {
                    price: formatMoney(locale, cheapest.priceCents, cheapest.currency),
                  })
                : null,
            }
          : undefined
      }
    >
      {offers === null ? (
        <div className="mt-5 flex flex-col items-start gap-3 rounded-2xl border border-dashed border-ink-200 p-5">
          <p role="alert" className="text-sm text-ink-700">
            {l.error}
          </p>
          <RetryButton label={l.retry} />
        </div>
      ) : offers.tours.length === 0 ? (
        <p className="mt-5 rounded-2xl border border-dashed border-ink-200 p-5 text-sm text-ink-500">
          {l.empty}
        </p>
      ) : (
        <>
          <ul className={`mt-5 grid gap-3 ${stacked ? '' : 'sm:grid-cols-3'}`}>
            {offers.tours.map((o) => (
              <TourCard key={o.id} o={o} locale={locale} />
            ))}
          </ul>
          {offers.isMock && (
            <p className="mt-4 flex items-start gap-2 text-xs font-medium text-amber-800">
              <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden />
              {l.mockNotice}
            </p>
          )}
        </>
      )}
    </OfferSection>
  );
}

export function ToursSkeleton({
  locale,
  stacked = false,
  collapsible = false,
  className = '',
}: {
  locale: Locale;
  stacked?: boolean;
  collapsible?: boolean;
  className?: string;
}) {
  const l = getMessages(locale).tours;
  return (
    <OfferSection
      id="tours"
      icon={MapIcon}
      iconClassName="bg-sky-50 text-sky-700"
      title={l.title}
      className={className}
      collapsible={collapsible ? {} : undefined}
      busy
    >
      <ul className={`mt-5 grid gap-3 ${stacked ? '' : 'sm:grid-cols-3'}`} aria-hidden>
        {[0, 1, 2].map((i) => (
          <li key={i} className="h-40 animate-pulse rounded-2xl bg-ink-50 ring-1 ring-ink-100" />
        ))}
      </ul>
    </OfferSection>
  );
}
