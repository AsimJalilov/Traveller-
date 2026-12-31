import { checkerHref, quoteTransit, transitEnabled } from '@/lib/transit';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { AlertTriangle, Compass, Info, SearchX } from 'lucide-react';
import { flagEmoji, REQUEST_LIMITS, type TripOption } from '@travelapp/core';
import { getPrisma, tripRepo } from '@travelapp/db';
import {
  format,
  currencySymbol,
  formatMoney,
  getMessages,
  isLocale,
  plural,
  regionName,
  type Locale,
} from '@travelapp/i18n';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { SearchForm, type SearchFormValues } from '@/components/search/search-form';
import { PageHeader } from '@/components/ui/page-header';
import { TripCard, type TripCountry } from '@/components/search/trip-card';
import { saveTripLabels } from '@/components/trips/trip-ui';
import { getCurrentUser } from '@/lib/auth/session';
import { displayCurrency } from '@/lib/currency';
import {
  parseSearch,
  pickSearchParams,
  runBudgetSearch,
  searchDefaults,
  todayUtc,
} from '@/lib/search/search';
import { clientIp, withinLimit } from '@/lib/rate-limit';
import { pageMetadata } from '@/lib/seo';
import { getDestinations } from '@/lib/visa';

export const dynamic = 'force-dynamic';

/** Over-budget options are shown only if within this share above the budget. */
const OVER_BUDGET_SLACK = 1.25;
const MAX_OVER_BUDGET = 3;

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/search'>): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = getMessages(locale);
  return pageMetadata(locale, {
    title: t.search.metaTitle,
    description: t.search.metaDescription,
    path: '/search',
  });
}

export default async function SearchPage({ params, searchParams }: PageProps<'/[locale]/search'>) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getMessages(locale);
  const user = await getCurrentUser().catch(() => null);
  const passport = user?.passports[0]?.countryCode ?? 'AZ';
  const today = todayUtc();

  const raw = pickSearchParams(await searchParams);
  const defaults = searchDefaults(today, user?.homeAirport ?? null);
  const values: SearchFormValues = {
    origin: raw.origin?.toUpperCase() || defaults.origin,
    departDate: raw.departDate || defaults.departDate,
    returnDate: raw.returnDate || defaults.returnDate,
    flexDays: raw.flexDays || defaults.flexDays,
    budget: raw.budget ?? defaults.budget,
    travelers: raw.travelers || defaults.travelers,
    visa: raw.visa || defaults.visa,
  };
  const submitted = raw.budget !== undefined;
  const parsed = submitted ? parseSearch(values, today) : null;
  const errors = parsed && !parsed.ok ? parsed.errors : {};

  return (
    <>
      <SiteHeader locale={locale} t={t} user={user} />
      <main id="main" className="mx-auto w-full max-w-6xl px-4 pt-6 pb-20 sm:px-6 sm:pt-10">
        <PageHeader title={t.search.title} subtitle={t.search.subtitle} />
        <p className="mt-1 text-subhead text-secondary-label">
          <span aria-hidden>{flagEmoji(passport)}</span>{' '}
          {format(t.search.passportNote, { passport: regionName(locale, passport) })}
        </p>

        <div className="mt-4">
          <SearchForm
            t={t}
            locale={locale}
            values={values}
            errors={errors}
            today={today}
            currencySymbol={currencySymbol(locale, displayCurrency(user?.currency))}
          />
        </div>

        {parsed?.ok ? (
          <Results
            t={t}
            locale={locale}
            passport={passport}
            params={parsed.params}
            currency={user?.currency ?? null}
            userId={user?.id ?? null}
          />
        ) : (
          !submitted && <EmptyState t={t} />
        )}
      </main>
      <SiteFooter t={t} locale={locale} />
    </>
  );
}

async function Results({
  t,
  locale,
  passport,
  params,
  currency,
  userId,
}: {
  t: ReturnType<typeof getMessages>;
  locale: Locale;
  passport: string;
  params: Parameters<typeof runBudgetSearch>[1];
  currency: string | null;
  /** Signed in: cards get "Save trip" (Səfərlərim); guests a sign-in link. */
  userId: string | null;
}) {
  const r = t.search.results;
  if (!(await withinLimit(REQUEST_LIMITS.search, await clientIp()))) {
    return (
      <section aria-live="polite" className="mt-10">
        <Notice tone="warn" icon={<AlertTriangle className="size-4" />}>
          {t.rateLimit.message}
        </Notice>
      </section>
    );
  }
  const [result, destinations] = await Promise.all([
    runBudgetSearch(passport, params, currency).catch((error: unknown) => {
      console.error('[search] failed:', error);
      return null;
    }),
    getDestinations(passport, locale),
  ]);
  if (!result) {
    return (
      <section aria-live="polite" className="mt-10">
        <Notice tone="warn" icon={<AlertTriangle className="size-4" />}>
          {t.destinations.error}
        </Notice>
      </section>
    );
  }
  const byCode = new Map((destinations ?? []).map((d) => [d.code, d]));
  const countryOf = (code: string): TripCountry => {
    const d = byCode.get(code);
    return {
      name: d?.name ?? regionName(locale, code),
      flag: d?.flag ?? flagEmoji(code),
      slug: d?.slug ?? null,
      stale: d ? d.freshness.status === 'needs_review' : false,
    };
  };
  const within = result.options.filter((o) => o.withinBudget && !o.exceedsMaxStay);
  const over = result.options
    .filter((o) => !within.includes(o) && o.totalCents <= result.budgetCents * OVER_BUDGET_SLACK)
    .slice(0, MAX_OVER_BUDGET);
  const budgetLabel = formatMoney(locale, result.budgetCents, result.currency);
  const saved = userId
    ? await tripRepo.savedTripKeys(getPrisma(), userId, todayUtc()).catch(() => new Map())
    : new Map<string, string>();
  const saveFor = (o: TripOption) => ({
    labels: saveTripLabels(t),
    signedIn: userId !== null,
    savedId: saved.get(tripRepo.tripKey(o.destinationCode, o.departDate, o.returnDate)) ?? null,
    returnPath: '/search',
  });
  const transit = await quoteTransit(result.options, passport);
  const transitFor = (o: TripOption) =>
    transitEnabled() && o.flight.transfers > 0
      ? {
          verdict: transit.get(o.destinationCode)?.verdict ?? null,
          checkerHref: checkerHref(locale, {
            passport,
            from: params.origin,
            to: o.airport,
            via: transit.get(o.destinationCode)?.airports,
          }),
        }
      : undefined;
  const cardProps = {
    t,
    locale,
    travelers: params.travelers,
    budgetCents: result.budgetCents,
    currency: result.currency,
    origin: params.origin,
  };

  return (
    <section aria-labelledby="results-title" className="mt-8" aria-live="polite">
      <div className="flex flex-col gap-3">
        <div>
          <h2 id="results-title" className="text-title-2 text-label">
            {within.length > 0
              ? plural(locale, r.within, within.length)
              : format(r.none, { budget: budgetLabel })}
          </h2>
          {/* Said once for the list instead of a chip on the first card. */}
          {within.length > 1 && (
            <p className="mt-0.5 text-subhead text-secondary-label">{r.sortedCheapest}</p>
          )}
        </div>
        <div className="flex flex-col gap-2 text-sm">
          {result.isMock && (
            <Notice tone="info" icon={<Info className="size-4" />}>
              {r.mockNotice}
            </Notice>
          )}
          {result.failed.length > 0 && (
            <Notice tone="warn" icon={<AlertTriangle className="size-4" />}>
              {r.partial}
            </Notice>
          )}
        </div>
      </div>

      {within.length > 0 ? (
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {within.map((o) => (
            <TripCard
              key={o.destinationCode}
              {...cardProps}
              option={o}
              country={countryOf(o.destinationCode)}
              save={saveFor(o)}
              transit={transitFor(o)}
            />
          ))}
        </div>
      ) : (
        <div className="mt-6 flex flex-col items-center gap-2 rounded-group bg-surface px-6 py-10 text-center ring-1 ring-ink-100">
          <SearchX aria-hidden className="size-10 text-ink-500" />
          <p className="max-w-md text-ink-500">
            {result.options.length === 0 ? r.noData : r.noneHint}
          </p>
        </div>
      )}

      {over.length > 0 && (
        <div className="mt-10">
          <h2 className="text-title-3 text-label">{r.overTitle}</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {over.map((o) => (
              <TripCard
                key={o.destinationCode}
                {...cardProps}
                option={o}
                country={countryOf(o.destinationCode)}
                save={saveFor(o)}
                transit={transitFor(o)}
              />
            ))}
          </div>
        </div>
      )}

      <p className="mt-8 text-xs text-ink-500">{r.priceNote}</p>
    </section>
  );
}

function Notice({
  tone,
  icon,
  children,
}: {
  tone: 'info' | 'warn';
  icon: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <p
      className={`flex items-start gap-2 rounded-xl px-3 py-2 ${tone === 'info' ? 'bg-sky-50 text-sky-800' : 'bg-amber-50 text-amber-800'}`}
    >
      <span aria-hidden className="mt-0.5">
        {icon}
      </span>
      {children}
    </p>
  );
}

function EmptyState({ t }: { t: ReturnType<typeof getMessages> }) {
  return (
    <div className="mt-10 flex flex-col items-center gap-3 rounded-group bg-surface px-6 py-10 text-center ring-1 ring-separator">
      <Compass aria-hidden className="size-10 text-brand-600" />
      <h2 className="text-xl font-bold">{t.search.empty.title}</h2>
      <p className="max-w-lg text-ink-500">{t.search.empty.text}</p>
    </div>
  );
}
