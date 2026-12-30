'use client';

import {
  AlertTriangle,
  Check,
  ExternalLink,
  FileCheck,
  Globe,
  Info,
  MapPin,
  ShieldCheck,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { filterInsurance, type InsuranceMarket, type InsuranceSort } from '@travelapp/core';
import { format, plural, type Locale } from '@travelapp/i18n';
import type { InsuranceComparisonData, InsuranceOfferView } from '@/lib/insurance';
import type { InsuranceLabels } from './insurance-labels';
import { RetryButton } from './retry-button';
import { OfferCard, OfferLink, OfferSection } from './offer-card';
import { Switch } from './trips/trip-controls';

type L = InsuranceLabels;

const coverKey = (c: { amount: number; currency: string }) => `${c.currency}:${c.amount}`;

function MarketLabel({ market, l }: { market: InsuranceMarket; l: L }) {
  const Icon = market === 'local' ? MapPin : Globe;
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-ink-100 px-2.5 py-1 text-xs font-semibold whitespace-nowrap text-ink-700">
      <Icon className="size-3.5" aria-hidden />
      {market === 'local' ? l.local : l.international}
    </span>
  );
}

function YesNo({ value, l, icons }: { value: boolean | null; l: L; icons?: boolean }) {
  if (value === null) return <span className="text-ink-500">{`— ${l.unknown}`}</span>;
  return (
    <span className="inline-flex items-center gap-1">
      {icons &&
        (value ? (
          <Check className="size-4 text-emerald-700" aria-hidden />
        ) : (
          <X className="size-4 text-rose-700" aria-hidden />
        ))}
      {value ? l.yes : l.no}
    </span>
  );
}

function RuleChip({ q, l }: { q: InsuranceOfferView; l: L }) {
  if (q.meetsRequirement === true)
    return (
      <span className="inline-flex w-fit items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold text-emerald-800 ring-1 ring-emerald-300 ring-inset">
        <Check className="size-3.5 shrink-0" aria-hidden />
        {l.meetsRequirement}
      </span>
    );
  if (q.meetsRequirement === false)
    return (
      <span className="inline-flex w-fit items-center gap-1 text-xs font-semibold text-amber-800">
        <AlertTriangle className="size-3.5 shrink-0" aria-hidden />
        {l.belowRequirement}
      </span>
    );
  return <span className="text-xs text-ink-500">{l.checkRequirement}</span>;
}

function Price({ q, l }: { q: InsuranceOfferView; l: L }) {
  return (
    <span
      className="text-lg font-bold whitespace-nowrap tabular-nums"
      title={q.approx ? l.approxHint : undefined}
    >
      {q.display.price}
    </span>
  );
}

const names = (q: InsuranceOfferView) => ({ insurer: q.insurerName, plan: q.planName });

function TermsLink({ q, l }: { q: InsuranceOfferView; l: L }) {
  return (
    <a
      href={q.termsUrl}
      target="_blank"
      rel="noopener noreferrer"
      data-info-link=""
      aria-label={format(l.termsAria, names(q))}
      className="inline-flex min-h-11 items-center gap-1 rounded-xl px-2 text-sm font-semibold whitespace-nowrap text-brand-700 hover:underline"
    >
      {l.terms}
      <ExternalLink className="size-3.5" aria-hidden />
    </a>
  );
}

function OfferCardRow({
  q,
  l,
  hasRequirement,
}: {
  q: InsuranceOfferView;
  l: L;
  hasRequirement: boolean;
}) {
  const facts: [string, React.ReactNode][] = [
    [l.cover, q.display.cover ?? '—'],
    [l.medical, <YesNo key="m" value={q.medical} l={l} />],
    [l.schengenValid, <YesNo key="s" value={q.schengenValid} l={l} icons />],
    [l.deductible, q.display.deductible ?? '—'],
  ];
  return (
    <OfferCard className="min-w-0 ring-ink-100">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="font-semibold text-balance break-words text-ink-900">{q.insurerName}</h3>
          <p className="text-sm break-words text-ink-500">{q.planName}</p>
        </div>
        <MarketLabel market={q.market} l={l} />
      </div>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
        {facts.map(([k, v]) => (
          <div key={k} className="min-w-0">
            <dt className="text-xs text-ink-500">{k}</dt>
            <dd className="font-semibold text-ink-900">{v}</dd>
          </div>
        ))}
      </dl>
      {hasRequirement && <RuleChip q={q} l={l} />}
      <div className="mt-auto flex flex-col gap-2">
        <Price q={q} l={l} />
        <div className="flex flex-wrap items-center gap-2">
          <OfferLink
            href={q.href}
            title={l.sponsored}
            ariaLabel={format(l.buyAria, names(q))}
            className="whitespace-nowrap"
          >
            {format(l.buy, { insurer: q.insurerName })}
            <ExternalLink className="size-3.5" aria-hidden />
          </OfferLink>
          <TermsLink q={q} l={l} />
        </div>
      </div>
    </OfferCard>
  );
}

export interface InsuranceComparisonProps {
  locale: Locale;
  labels: L;
  data: InsuranceComparisonData;
  /** "7 günlük səfər üçün, 1 nəfər" or the trip's dates. */
  subtitle: string;
  /** Narrow column: cards only, no table. */
  stacked?: boolean;
  /** Offers shown before "Show more" (default 6). */
  pageSize?: number;
  /** Trip page: "Change trip dates" link in the empty state. */
  changeDatesHref?: string;
  /** Country page: closed row with the cheapest offer's price. */
  collapsible?: boolean;
  className?: string;
}

/**
 * Neutral comparison of local and international insurance offers: the user filters, sorts and
 * chooses. No row is pre-selected, ranked or highlighted. Money strings come from the server.
 */
export function InsuranceComparison({
  locale,
  labels: l,
  data,
  subtitle,
  stacked = false,
  pageSize = 6,
  changeDatesHref,
  collapsible = false,
  className = '',
}: InsuranceComparisonProps) {
  const [schengenOnly, setSchengenOnly] = useState(false);
  const [minCover, setMinCover] = useState<string | null>(null);
  const [sort, setSort] = useState<InsuranceSort>('price');
  const [showAll, setShowAll] = useState(false);

  const threshold = data.coverOptions.find((c) => coverKey(c) === minCover) ?? null;
  const rows = useMemo(
    () => filterInsurance(data.quotes, { schengenOnly, minCover: threshold, sort }),
    [data.quotes, schengenOnly, threshold, sort],
  );
  const visible = showAll ? rows : rows.slice(0, pageSize);
  const hasRequirement = data.requirement !== null;
  const clear = () => {
    setSchengenOnly(false);
    setMinCover(null);
    setSort('price');
  };
  const chip = (selected: boolean) =>
    `inline-flex min-h-11 shrink-0 items-center rounded-full px-4 text-sm font-semibold whitespace-nowrap ring-1 ring-inset ${
      selected
        ? 'bg-ink-900 text-on-fill ring-ink-900'
        : 'bg-surface text-ink-700 ring-ink-200 hover:bg-ink-50'
    }`;
  const headers = [
    l.insurer,
    l.market,
    l.cover,
    l.medical,
    l.schengenValid,
    l.deductible,
    ...(hasRequirement ? [l.ruleColumn] : []),
    l.price,
  ];

  return (
    <OfferSection
      id="insurance"
      icon={ShieldCheck}
      iconClassName="bg-emerald-50 text-emerald-700"
      title={l.title}
      subtitle={subtitle}
      className={className}
      // Quotes come cheapest first.
      collapsible={collapsible ? { value: data.quotes[0]?.display.price ?? null } : undefined}
    >
      <p className="mt-5 flex items-start gap-2 rounded-2xl bg-ink-50 p-4 text-sm leading-relaxed text-ink-700 ring-1 ring-ink-100">
        <Info className="mt-0.5 size-4 shrink-0 text-ink-500" aria-hidden />
        {l.disclaimer}
      </p>

      {data.requirement && (
        <p className="mt-3 flex items-start gap-2 text-sm text-ink-900">
          <FileCheck className="mt-0.5 size-4 shrink-0 text-brand-600" aria-hidden />
          <span className="min-w-0 flex-1">
            {data.requirement.line}{' '}
            <a
              href={data.requirement.sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              data-info-link=""
              className="inline-flex min-h-11 items-center gap-1 font-semibold text-brand-700 underline underline-offset-2 sm:min-h-0"
            >
              {l.source}
              <ExternalLink className="size-3.5" aria-hidden />
            </a>
          </span>
        </p>
      )}

      {data.status === 'error' ? (
        <div className="mt-5 flex flex-col items-start gap-3 rounded-2xl border border-dashed border-ink-200 p-5">
          <p role="alert" className="text-sm text-ink-700">
            {l.error}
          </p>
          <RetryButton label={l.retry} />
        </div>
      ) : data.quotes.length === 0 ? (
        <div className="mt-5 rounded-2xl border border-dashed border-ink-200 p-5 text-sm text-ink-500">
          <p>{l.empty}</p>
          {changeDatesHref && (
            <Link
              href={changeDatesHref}
              className="mt-1 inline-flex min-h-11 items-center font-semibold text-brand-700 hover:underline"
            >
              {l.changeDates}
            </Link>
          )}
        </div>
      ) : (
        <>
          <div className="mt-5 min-w-0 space-y-3">
            <Switch
              id="insurance-schengen"
              label={l.filterSchengen}
              checked={schengenOnly}
              onChange={setSchengenOnly}
            />
            {data.coverOptions.length > 1 && (
              <div className="min-w-0">
                <p id="insurance-cover-label" className="text-sm font-semibold text-ink-900">
                  {l.minCover}
                </p>
                <div
                  role="group"
                  aria-labelledby="insurance-cover-label"
                  className="-mx-1 mt-2 flex max-w-full gap-2 overflow-x-auto px-1 pb-1"
                >
                  <button
                    type="button"
                    aria-pressed={minCover === null}
                    onClick={() => setMinCover(null)}
                    className={chip(minCover === null)}
                  >
                    {l.allCovers}
                  </button>
                  {data.coverOptions.map((c) => (
                    <button
                      key={coverKey(c)}
                      type="button"
                      aria-pressed={minCover === coverKey(c)}
                      onClick={() => setMinCover(coverKey(c))}
                      className={chip(minCover === coverKey(c))}
                    >
                      {c.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
            <div>
              <p id="insurance-sort-label" className="text-sm font-semibold text-ink-900">
                {l.sortLabel}
              </p>
              {/* Toggle buttons (one pressed at a time): simple keyboard use, Tab + Enter. */}
              <div
                role="group"
                aria-labelledby="insurance-sort-label"
                className="mt-2 inline-flex flex-wrap gap-1 rounded-2xl bg-ink-50 p-1 ring-1 ring-ink-100"
              >
                {(['price', 'cover'] as const).map((s) => (
                  <button
                    key={s}
                    type="button"
                    aria-pressed={sort === s}
                    onClick={() => setSort(s)}
                    className={`min-h-11 rounded-xl px-4 text-sm font-semibold ${
                      sort === s ? 'bg-surface text-ink-900 shadow-soft' : 'text-ink-700'
                    }`}
                  >
                    {s === 'price' ? l.sortPrice : l.sortCover}
                  </button>
                ))}
              </div>
            </div>
            <p aria-live="polite" className="text-sm text-ink-500">
              {plural(locale, l.count, rows.length)}
            </p>
          </div>

          {rows.length === 0 ? (
            <div className="mt-4 flex flex-col items-start gap-2 rounded-2xl border border-dashed border-ink-200 p-5 text-sm text-ink-500">
              <p>{l.noMatch}</p>
              <button
                type="button"
                onClick={clear}
                className="inline-flex min-h-11 items-center font-semibold text-brand-700 hover:underline"
              >
                {l.clearFilters}
              </button>
            </div>
          ) : (
            <>
              <ul className={`mt-4 grid gap-3 ${stacked ? '' : 'sm:grid-cols-2 lg:hidden'}`}>
                {visible.map((q) => (
                  <OfferCardRow key={q.id} q={q} l={l} hasRequirement={hasRequirement} />
                ))}
              </ul>
              {!stacked && (
                <div className="mt-4 hidden lg:block">
                  <table className="w-full text-left text-sm">
                    <caption className="sr-only">{l.tableCaption}</caption>
                    <thead className="text-xs text-ink-500">
                      <tr className="border-b border-ink-100">
                        {headers.map((h) => (
                          <th key={h} scope="col" className="px-3 py-2 font-medium">
                            {h}
                          </th>
                        ))}
                        <th scope="col" className="px-3 py-2">
                          <span className="sr-only">{l.terms}</span>
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-ink-100">
                      {visible.map((q) => (
                        <tr key={q.id} className="align-top">
                          <td className="px-3 py-3">
                            <span className="block font-semibold text-ink-900">
                              {q.insurerName}
                            </span>
                            <span className="block text-ink-500">{q.planName}</span>
                          </td>
                          <td className="px-3 py-3">
                            <MarketLabel market={q.market} l={l} />
                          </td>
                          <td className="px-3 py-3 font-semibold whitespace-nowrap">
                            {q.display.cover ?? '—'}
                          </td>
                          <td className="px-3 py-3 whitespace-nowrap">
                            <YesNo value={q.medical} l={l} />
                          </td>
                          <td className="px-3 py-3 whitespace-nowrap">
                            <YesNo value={q.schengenValid} l={l} icons />
                          </td>
                          <td className="px-3 py-3 whitespace-nowrap">
                            {q.display.deductible ?? '—'}
                          </td>
                          {hasRequirement && (
                            <td className="px-3 py-3">
                              <RuleChip q={q} l={l} />
                            </td>
                          )}
                          <td className="px-3 py-3">
                            <Price q={q} l={l} />
                          </td>
                          <td className="px-3 py-3">
                            <div className="flex items-center gap-1">
                              <OfferLink
                                href={q.href}
                                title={l.sponsored}
                                ariaLabel={format(l.buyAria, names(q))}
                                className="whitespace-nowrap"
                              >
                                {l.go}
                                <ExternalLink className="size-3.5" aria-hidden />
                              </OfferLink>
                              <TermsLink q={q} l={l} />
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              {!showAll && rows.length > pageSize && (
                <button
                  type="button"
                  onClick={() => setShowAll(true)}
                  className="mt-3 inline-flex min-h-11 items-center rounded-xl px-3 text-sm font-semibold text-brand-700 ring-1 ring-brand-200 hover:bg-brand-50"
                >
                  {format(l.showMore, { n: rows.length - pageSize })}
                </button>
              )}
            </>
          )}
        </>
      )}

      {data.status === 'ok' && data.failedMarkets.length > 0 && (
        <div className="mt-4 flex flex-wrap items-center gap-3 rounded-2xl bg-amber-50 p-4 text-sm text-amber-900 ring-1 ring-amber-200">
          <AlertTriangle className="size-4 shrink-0" aria-hidden />
          <span className="min-w-0 flex-1">
            {data.failedMarkets
              .map((m) =>
                format(l.partialError, { market: m === 'local' ? l.local : l.international }),
              )
              .join(' ')}
          </span>
          <RetryButton label={l.retry} />
        </div>
      )}
      {data.isMock && data.status === 'ok' && (
        <p className="mt-4 text-xs font-medium text-amber-800">{l.mockNotice}</p>
      )}
    </OfferSection>
  );
}

/** Static skeleton while offers load: the disclaimer is real, controls are not shown yet. */
export function InsuranceSkeleton({
  labels: l,
  stacked = false,
  collapsible = false,
  className = '',
}: {
  labels: Pick<L, 'title' | 'disclaimer'>;
  stacked?: boolean;
  collapsible?: boolean;
  className?: string;
}) {
  return (
    <OfferSection
      id="insurance"
      icon={ShieldCheck}
      iconClassName="bg-emerald-50 text-emerald-700"
      title={l.title}
      className={className}
      collapsible={collapsible ? {} : undefined}
      busy
    >
      <p className="mt-5 flex items-start gap-2 rounded-2xl bg-ink-50 p-4 text-sm leading-relaxed text-ink-700 ring-1 ring-ink-100">
        <Info className="mt-0.5 size-4 shrink-0 text-ink-500" aria-hidden />
        {l.disclaimer}
      </p>
      <ul className={`mt-5 grid gap-3 ${stacked ? '' : 'sm:grid-cols-3'}`} aria-hidden>
        {[0, 1, 2].map((i) => (
          <li key={i} className="h-44 animate-pulse rounded-2xl bg-ink-50 ring-1 ring-ink-100" />
        ))}
      </ul>
    </OfferSection>
  );
}
