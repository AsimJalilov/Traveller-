import { ExternalLink, Info, Smartphone, Sparkles } from 'lucide-react';
import type { RankedEsimPlan } from '@travelapp/core';
import { format, formatMoney, plural, type Locale, type Messages } from '@travelapp/i18n';
import { partnerHref } from '@/lib/search/search';
import { OfferCard, OfferLink, OfferSection } from './offer-card';

export function EsimSection({
  t,
  locale,
  countryCode,
  offers,
  className = '',
  stacked = false,
  collapsible = false,
}: {
  t: Messages;
  locale: Locale;
  countryCode: string;
  offers: { plans: RankedEsimPlan[]; isMock: boolean } | null;
  className?: string;
  /** One plan per row (narrow side column, e.g. the trip page). */
  stacked?: boolean;
  /** Country page: closed row with the cheapest plan's price. */
  collapsible?: boolean;
}) {
  const e = t.esim;
  const cheapest = offers?.plans.reduce<RankedEsimPlan | null>(
    (best, p) => (!best || p.priceCents < best.priceCents ? p : best),
    null,
  );
  return (
    <OfferSection
      id="esim"
      icon={Smartphone}
      iconClassName="bg-violet-50 text-violet-600"
      title={e.title}
      subtitle={e.subtitle}
      className={className}
      collapsible={
        collapsible
          ? {
              value: cheapest
                ? format(t.country.fromPrice, {
                    price: formatMoney(locale, cheapest.priceCents, cheapest.currency),
                  })
                : null,
            }
          : undefined
      }
    >
      {!offers || offers.plans.length === 0 ? (
        <p className="mt-5 rounded-2xl border border-dashed border-ink-200 p-5 text-sm text-ink-500">
          {e.unavailable}
        </p>
      ) : (
        <>
          <ul className={`mt-5 grid gap-3 ${stacked ? '' : 'sm:grid-cols-3'}`}>
            {offers.plans.map((p) => (
              <OfferCard
                key={p.id}
                className={p.bestValue ? 'bg-violet-50/50 ring-violet-200' : 'ring-ink-100'}
              >
                {p.bestValue && (
                  <span className="absolute -top-2.5 left-4 inline-flex items-center gap-1 rounded-full bg-violet-600 px-2 py-0.5 text-xs font-semibold text-on-fill">
                    <Sparkles className="size-3" aria-hidden /> {e.bestValue}
                  </span>
                )}
                <div>
                  <p className="text-xl font-extrabold tracking-tight">
                    {p.dataGb === null ? e.unlimited : format(e.data, { gb: p.dataGb })}
                  </p>
                  <p className="text-sm text-ink-500">
                    {plural(locale, e.validity, p.validityDays)}
                  </p>
                </div>
                <div className="mt-auto flex items-center justify-between gap-2">
                  <span className="text-lg font-bold">
                    {formatMoney(locale, p.priceCents, p.currency)}
                  </span>
                  <OfferLink
                    href={partnerHref(p.provider, 'esim', countryCode, p.bookingUrl)}
                    title={e.sponsored}
                  >
                    {e.buy}
                    {/* Unique name per plan: "Bax: 5 GB, 7 gün, 9 $". */}
                    <span className="sr-only">
                      {`: ${p.dataGb === null ? e.unlimited : format(e.data, { gb: p.dataGb })}, ${plural(locale, e.validity, p.validityDays)}, ${formatMoney(locale, p.priceCents, p.currency)}`}
                    </span>
                    <ExternalLink className="size-3.5" aria-hidden />
                  </OfferLink>
                </div>
              </OfferCard>
            ))}
          </ul>
          <p className="mt-4 flex items-start gap-2 text-xs text-ink-500">
            <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden />
            {offers.isMock ? `${e.demo} ${e.note}` : e.note}
          </p>
        </>
      )}
    </OfferSection>
  );
}
