import { ExternalLink, Info, Smartphone, Sparkles } from 'lucide-react';
import type { RankedEsimPlan } from '@travelapp/core';
import { format, formatMoney, plural, type Locale, type Messages } from '@travelapp/i18n';
import { partnerHref } from '@/lib/search/search';

export function EsimSection({
  t,
  locale,
  countryCode,
  offers,
  className = '',
  stacked = false,
}: {
  t: Messages;
  locale: Locale;
  countryCode: string;
  offers: { plans: RankedEsimPlan[]; isMock: boolean } | null;
  className?: string;
  /** One plan per row (narrow side column, e.g. the trip page). */
  stacked?: boolean;
}) {
  const e = t.esim;
  return (
    <section
      id="esim"
      aria-labelledby="esim-title"
      className={`scroll-mt-20 rounded-[1.75rem] bg-white p-6 shadow-soft ring-1 ring-ink-100 sm:p-8 ${className}`}
    >
      <div className="flex items-start gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-violet-50 text-violet-600">
          <Smartphone className="size-5" aria-hidden />
        </span>
        <div>
          <h2 id="esim-title" className="text-lg font-bold">
            {e.title}
          </h2>
          <p className="mt-0.5 text-sm text-ink-500">{e.subtitle}</p>
        </div>
      </div>

      {!offers || offers.plans.length === 0 ? (
        <p className="mt-5 rounded-2xl border border-dashed border-ink-200 p-5 text-sm text-ink-500">
          {e.unavailable}
        </p>
      ) : (
        <>
          <ul className={`mt-5 grid gap-3 ${stacked ? '' : 'sm:grid-cols-3'}`}>
            {offers.plans.map((p) => (
              <li
                key={p.id}
                className={`relative flex flex-col gap-3 rounded-2xl p-4 ring-1 ${p.bestValue ? 'bg-violet-50/50 ring-violet-200' : 'ring-ink-100'}`}
              >
                {p.bestValue && (
                  <span className="absolute -top-2.5 left-4 inline-flex items-center gap-1 rounded-full bg-violet-600 px-2 py-0.5 text-xs font-semibold text-white">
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
                  <a
                    href={partnerHref(p.provider, 'esim', countryCode, p.bookingUrl)}
                    target="_blank"
                    rel="sponsored nofollow noopener"
                    title={e.sponsored}
                    className="inline-flex min-h-11 items-center gap-1 rounded-xl bg-ink-900 px-4 text-sm font-semibold text-white hover:bg-ink-700"
                  >
                    {e.buy}
                    {/* Unique name per plan: "Bax: 5 GB, 7 gün, 9 $". */}
                    <span className="sr-only">
                      {`: ${p.dataGb === null ? e.unlimited : format(e.data, { gb: p.dataGb })}, ${plural(locale, e.validity, p.validityDays)}, ${formatMoney(locale, p.priceCents, p.currency)}`}
                    </span>
                    <ExternalLink className="size-3.5" aria-hidden />
                  </a>
                </div>
              </li>
            ))}
          </ul>
          <p className="mt-4 flex items-start gap-2 text-xs text-ink-500">
            <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden />
            {offers.isMock ? `${e.demo} ${e.note}` : e.note}
          </p>
        </>
      )}
    </section>
  );
}
