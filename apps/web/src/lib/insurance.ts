import 'server-only';
import {
  cached,
  coverDays,
  createInsuranceProviders,
  insuranceCoverOptions,
  isMockInsuranceProvider,
  mergeInsurance,
  requirementApplies,
  settleInsurance,
  type Cache,
  type ComparedQuote,
  type CoverThreshold,
  type InsuranceMarket,
  type InsuranceProvider,
  type VisaType,
} from '@travelapp/core';
import { getPrisma, insuranceRepo } from '@travelapp/db';
import { format, formatMoney, getMessages, isLocale, type Locale } from '@travelapp/i18n';
import { userMoney } from '@/lib/currency';
import { partnerHref } from '@/lib/search/search';
import { getSearchCache } from '@/lib/search/redis';

const TTL_SECONDS = 6 * 3600;

/** One comparison row: price in the user's currency, partner link through `/go`. */
export interface InsuranceOfferView extends ComparedQuote {
  /** True when the price was converted from the insurer's currency (shown with "≈"). */
  approx: boolean;
  /** `/go?k=insurance…` link (relative). */
  href: string;
  /** Formatted on the server with the page's formatters ("30.000 €", "≈ 8,34 ₼-dan"). */
  display: { cover: string | null; deductible: string | null; price: string };
}

export interface CoverOptionView extends CoverThreshold {
  /** "30.000 €+" */
  label: string;
}

export interface InsuranceRequirementView {
  /** Stored text for the locale with `{amount}` filled in. */
  line: string;
  sourceUrl: string;
  minMedicalCover: number;
  coverCurrency: string;
}

export interface InsuranceComparisonData {
  /** `error`: every provider failed (the page still renders). */
  status: 'ok' | 'error';
  /** All usable quotes, cheapest first; filters are applied by the caller. */
  quotes: InsuranceOfferView[];
  /** Thresholds in one currency (requirement currency, else the most used). */
  coverOptions: CoverOptionView[];
  failedMarkets: InsuranceMarket[];
  isMock: boolean;
  requirement: InsuranceRequirementView | null;
  startDate: string;
  endDate: string;
  days: number;
  travelers: number;
  currency: string;
}

export interface InsuranceParams {
  countryCode: string;
  startDate: string;
  endDate: string;
  travelers: number;
  visaType: VisaType | null;
  /** The user's currency setting (guests: AZN). */
  preferredCurrency: string | null | undefined;
  locale: Locale;
}

type StoredRequirement = Awaited<ReturnType<typeof insuranceRepo.publishedRequirement>>;

export interface InsuranceDeps {
  providers?: () => InsuranceProvider[];
  cache?: Cache;
  requirement?: (code: string) => Promise<StoredRequirement>;
}

/** Stored text in the locale (fallback en, then az), else the standard i18n line. */
export function requirementLine(
  stored: { text: unknown; minMedicalCover: number; coverCurrency: string },
  locale: Locale,
): string {
  const text =
    stored.text && typeof stored.text === 'object' ? (stored.text as Record<string, unknown>) : {};
  const pick = [locale, 'en', 'az']
    .filter(isLocale)
    .map((l) => text[l])
    .find((v): v is string => typeof v === 'string' && v.trim() !== '');
  const amount = formatMoney(locale, stored.minMedicalCover * 100, stored.coverCurrency);
  return format(pick ?? getMessages(locale).insurance.requiredForVisa, { amount });
}

/**
 * Local + international quotes for the trip window, merged into one neutral list. Each provider
 * is cached on its own (6 h), so one failing provider never hides the others' cached offers.
 */
export async function getInsuranceComparison(
  p: InsuranceParams,
  deps: InsuranceDeps = {},
): Promise<InsuranceComparisonData> {
  const days = coverDays(p.startDate, p.endDate);
  const base = {
    startDate: p.startDate,
    endDate: p.endDate,
    days,
    travelers: p.travelers,
  };
  const [money, stored] = await Promise.all([
    userMoney(p.preferredCurrency),
    (deps.requirement ?? ((c) => insuranceRepo.publishedRequirement(getPrisma(), c)))(
      p.countryCode,
    ).catch((e: unknown) => {
      console.error('[insurance] requirement', e instanceof Error ? e.message : e);
      return null;
    }),
  ]);
  let providers: InsuranceProvider[];
  try {
    providers = (deps.providers ?? (() => createInsuranceProviders()))();
  } catch (error) {
    console.error('[insurance]', error instanceof Error ? error.message : error);
    return {
      ...base,
      status: 'error',
      quotes: [],
      coverOptions: [],
      failedMarkets: [],
      isMock: false,
      requirement: null,
      currency: money.currency,
    };
  }
  const cache = 'cache' in deps ? deps.cache : getSearchCache();
  const q = {
    destinationCode: p.countryCode,
    startDate: p.startDate,
    endDate: p.endDate,
    travelers: p.travelers,
    currency: money.currency,
  };
  const results = await settleInsurance(
    providers,
    (provider) =>
      cached(
        cache,
        `ins:${provider.name}:${p.countryCode}:${p.startDate}:${p.endDate}:${p.travelers}`,
        TTL_SECONDS,
        () => provider.quotesFor(q),
      ),
    (name, error) =>
      console.error(`[insurance] ${name}:`, error instanceof Error ? error.message : error),
  );

  const rule =
    stored &&
    requirementApplies(
      {
        required: stored.required,
        minMedicalCover: stored.minMedicalCover,
        coverCurrency: stored.coverCurrency,
        appliesTo: stored.appliesTo,
        verifiedBy: stored.verifiedBy,
      },
      p.visaType,
    )
      ? stored
      : null;
  const merged = mergeInsurance(results, rule);
  const l = getMessages(p.locale).insurance;
  const major = (amount: number | null, currency: string | null) =>
    amount === null || !currency ? null : formatMoney(p.locale, amount * 100, currency);
  const quotes: InsuranceOfferView[] = merged.quotes
    .map((quote) => {
      const converts = quote.currency !== money.currency && money.converts(quote.currency);
      const priceCents = converts ? money.show(quote.priceCents, quote.currency) : quote.priceCents;
      const currency = converts ? money.currency : quote.currency;
      return {
        ...quote,
        priceCents,
        currency,
        approx: converts,
        display: {
          cover: major(quote.coverAmount, quote.coverCurrency),
          deductible: major(quote.deductible, quote.deductibleCurrency),
          price: format(converts ? l.fromApprox : l.from, {
            price: formatMoney(p.locale, priceCents, currency),
          }),
        },
        href: partnerHref(
          quote.provider,
          'insurance',
          p.countryCode,
          quote.bookingUrl,
          quote.market,
        ),
      };
    })
    .sort((a, b) => a.priceCents - b.priceCents || a.id.localeCompare(b.id));

  return {
    ...base,
    status: merged.allFailed ? 'error' : 'ok',
    quotes,
    coverOptions: insuranceCoverOptions(quotes, rule?.coverCurrency).map((c) => ({
      ...c,
      label: format(l.coverAtLeast, { amount: formatMoney(p.locale, c.amount * 100, c.currency) }),
    })),
    failedMarkets: merged.failedMarkets,
    isMock: providers.some((x) => isMockInsuranceProvider(x.name)),
    requirement: rule
      ? {
          line: requirementLine(rule, p.locale),
          sourceUrl: rule.sourceUrl,
          minMedicalCover: rule.minMedicalCover,
          coverCurrency: rule.coverCurrency,
        }
      : null,
    currency: money.currency,
  };
}
