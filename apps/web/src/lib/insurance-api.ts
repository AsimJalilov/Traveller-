import 'server-only';
import {
  INSURANCE_SORTS,
  filterInsurance,
  parseCoverThreshold,
  type InsuranceSort,
} from '@travelapp/core';
import {
  format,
  formatMoney,
  formatNumber,
  getMessages,
  plural,
  type Locale,
} from '@travelapp/i18n';
import type { InsuranceComparisonData, InsuranceOfferView } from '@/lib/insurance';
import type { TourOffers } from '@/lib/tours';
import { siteUrl } from '@/lib/seo';

export interface InsuranceApiFilters {
  schengenOnly: boolean;
  minCover: ReturnType<typeof parseCoverThreshold>;
  sort: InsuranceSort;
}

export function insuranceFiltersOf(q: URLSearchParams): InsuranceApiFilters {
  const sort = q.get('sort');
  return {
    schengenOnly: q.get('schengenOnly') === '1' || q.get('schengenOnly') === 'true',
    minCover: parseCoverThreshold(q.get('minCover'), q.get('minCoverCurrency')),
    sort: (INSURANCE_SORTS as readonly string[]).includes(sort ?? '')
      ? (sort as InsuranceSort)
      : 'price',
  };
}

/** One row for the phone app, texts formatted here (Hermes lacks some az formats). */
function rowJson(q: InsuranceOfferView, site: string) {
  return {
    id: q.id,
    provider: q.provider,
    market: q.market,
    insurerName: q.insurerName,
    planName: q.planName,
    coverAmount: q.coverAmount,
    coverCurrency: q.coverCurrency,
    medical: q.medical,
    schengenValid: q.schengenValid,
    deductible: q.deductible,
    deductibleCurrency: q.deductibleCurrency,
    priceCents: q.priceCents,
    currency: q.currency,
    approx: q.approx,
    meetsRequirement: q.meetsRequirement,
    termsUrl: q.termsUrl,
    href: site + q.href,
    display: q.display,
  };
}

/**
 * `GET /api/v1/countries/:slug/insurance`: the same rows and order as the web comparison for the
 * same filters (both use `filterInsurance` on the same merged list).
 */
export function insuranceJson(
  data: InsuranceComparisonData,
  filters: InsuranceApiFilters,
  locale: Locale,
  dateRange?: string,
) {
  const l = getMessages(locale).insurance;
  const site = siteUrl();
  const rows = filterInsurance(data.quotes, filters);
  const people = plural(locale, l.travelers, data.travelers);
  return {
    status: data.status,
    startDate: data.startDate,
    endDate: data.endDate,
    days: data.days,
    travelers: data.travelers,
    currency: data.currency,
    isMock: data.isMock,
    failedMarkets: data.failedMarkets,
    requirement: data.requirement,
    filters: {
      schengenOnly: filters.schengenOnly,
      minCover: filters.minCover,
      sort: filters.sort,
    },
    total: data.quotes.length,
    count: rows.length,
    coverOptions: data.coverOptions,
    items: rows.map((q) => rowJson(q, site)),
    display: {
      subtitle: dateRange
        ? format(l.forDates, { range: dateRange, travelers: people })
        : format(l.forDays, { days: data.days, travelers: people }),
      count: plural(locale, l.count, rows.length),
    },
  };
}

export function toursJson(offers: TourOffers, locale: Locale) {
  const l = getMessages(locale).tours;
  const site = siteUrl();
  return {
    isMock: offers.isMock,
    items: offers.tours.map((o) => ({
      id: o.id,
      provider: o.provider,
      title: o.title,
      durationHours: o.durationHours,
      rating: o.rating,
      reviewCount: o.reviewCount,
      priceCents: o.priceCents,
      currency: o.currency,
      approx: o.approx,
      href: site + o.href,
      display: {
        duration:
          o.durationHours === null
            ? null
            : format(l.duration, {
                hours: formatNumber(locale, o.durationHours),
              }),
        rating:
          o.rating === null
            ? null
            : `${format(l.rating, { rating: formatNumber(locale, o.rating) })}${o.reviewCount !== null ? ` (${plural(locale, l.reviews, o.reviewCount)})` : ''}`,
        price: format(o.approx ? l.fromApprox : l.from, {
          price: formatMoney(locale, o.priceCents, o.currency),
        }),
      },
    })),
  };
}
