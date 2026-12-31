import Link from 'next/link';
import { ExternalLink, FileWarning, Pencil, Plus, Trash2 } from 'lucide-react';
import {
  SUPPORTED_PASSPORTS,
  flagEmoji,
  isPublishedTransitRule,
  needsReview,
} from '@travelapp/core';
import { getPrisma, transitRepo, type TransitRule } from '@travelapp/db';
import { format, formatDate, getMessages, regionName, type Locale } from '@travelapp/i18n';
import { ConfirmButton } from '@/components/admin/confirm-button';
import { FreshnessPill, PageTitle, PrimaryLink, Toast } from '@/components/admin/ui';
import { topTransitGaps } from '@/lib/transit';
import { deleteTransitRuleAction } from './actions';
import { placeLabel } from './helpers';

export const dynamic = 'force-dynamic';

const FILTERS = [
  'all',
  'draft',
  'published',
  'stale',
  'source_changed',
  'source_unreachable',
  'needs_input',
] as const;
type Filter = (typeof FILTERS)[number];

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

/**
 * Admin: Tranzit qaydaları — filter chips + passport, cards like Pasport qaydaları, and the
 * "Boşluqlar" tab (top unknown passport × airport pairs; anonymous counters only).
 */
export default async function TransitRulesPage({
  params,
  searchParams,
}: PageProps<'/[locale]/admin/transit-rules'>) {
  const locale = (await params).locale as Locale;
  const sp = await searchParams;
  const m = getMessages(locale);
  const t = m.admin.transitRules;
  const tab = one(sp.tab) === 'gaps' ? 'gaps' : 'rules';
  const f = one(sp.filter);
  const filter: Filter = (FILTERS as readonly string[]).includes(f ?? '') ? (f as Filter) : 'all';
  const passportQ = one(sp.passport)?.toUpperCase();
  const passport = passportQ && /^[A-Z]{2}$/.test(passportQ) ? passportQ : null;
  const placeQ = one(sp.place)?.toUpperCase() ?? '';
  const base = `/${locale}/admin/transit-rules`;
  const href = (q: Record<string, string | null>) => {
    const p = new URLSearchParams();
    const all = { filter, passport, place: placeQ || null, ...q };
    for (const [k, v] of Object.entries(all)) if (v && v !== 'all') p.set(k, v);
    const s = p.toString();
    return s ? `${base}?${s}` : base;
  };
  const chip = (on: boolean) =>
    `inline-flex min-h-11 items-center rounded-full px-3.5 text-sm font-medium ring-1 ${
      on
        ? 'bg-brand-600 text-on-fill ring-brand-600'
        : 'bg-surface text-ink-700 ring-ink-200 hover:bg-ink-50'
    }`;

  return (
    <>
      <PageTitle
        title={t.title}
        action={
          <PrimaryLink href={`${base}/new${passport ? `?passport=${passport}` : ''}`}>
            <Plus className="size-4" aria-hidden /> {t.new}
          </PrimaryLink>
        }
      />
      <Toast kind={typeof sp.toast === 'string' ? sp.toast : undefined} t={m.admin.toast} />
      <p className="mb-4 max-w-3xl text-sm text-ink-500">{t.intro}</p>

      <nav aria-label={t.title} className="mb-4 flex gap-2">
        <Link
          href={base}
          aria-current={tab === 'rules' ? 'page' : undefined}
          className={chip(tab === 'rules')}
        >
          {t.tabs.rules}
        </Link>
        <Link
          href={`${base}?tab=gaps`}
          aria-current={tab === 'gaps' ? 'page' : undefined}
          className={chip(tab === 'gaps')}
        >
          {t.tabs.gaps}
        </Link>
      </nav>

      {tab === 'gaps' ? (
        <Gaps t={t} days={one(sp.days) === '30' ? 30 : 7} base={base} chip={chip} />
      ) : (
        <Rules
          t={t}
          m={m}
          locale={locale}
          filter={filter}
          passport={passport}
          place={placeQ}
          href={href}
          chip={chip}
        />
      )}
    </>
  );
}

async function Gaps({
  t,
  days,
  base,
  chip,
}: {
  t: ReturnType<typeof getMessages>['admin']['transitRules'];
  days: 7 | 30;
  base: string;
  chip: (on: boolean) => string;
}) {
  const g = await topTransitGaps(days, 20);
  return (
    <section aria-labelledby="gaps-title" className="space-y-3">
      <h2 id="gaps-title" className="sr-only">
        {t.tabs.gaps}
      </h2>
      <p className="max-w-3xl text-sm text-ink-500">{t.gaps.intro}</p>
      <div className="flex gap-2">
        {([7, 30] as const).map((d) => (
          <Link key={d} href={`${base}?tab=gaps&days=${d}`} className={chip(days === d)}>
            {d === 7 ? t.gaps.days7 : t.gaps.days30}
          </Link>
        ))}
      </div>
      <p className="text-sm text-ink-700">
        {format(t.gaps.share, { unknown: g.unknown, checks: g.checks })}
      </p>
      {g.gaps.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-ink-200 bg-surface p-8 text-center text-ink-500">
          {t.gaps.empty}
        </p>
      ) : (
        <table className="w-full max-w-xl overflow-hidden rounded-2xl bg-surface text-sm ring-1 ring-ink-100">
          <thead className="bg-ink-50 text-left">
            <tr>
              <th className="px-4 py-2">{t.gaps.passport}</th>
              <th className="px-4 py-2">{t.gaps.place}</th>
              <th className="px-4 py-2 text-right">{t.gaps.count}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-ink-100">
            {g.gaps.map((x) => (
              <tr key={`${x.passport}-${x.place}`}>
                <td className="px-4 py-2 font-semibold">{x.passport}</td>
                <td className="px-4 py-2">
                  <Link
                    href={`${base}?passport=${x.passport}&place=${x.place}`}
                    className="text-brand-700 hover:underline"
                  >
                    {x.place}
                  </Link>
                </td>
                <td className="px-4 py-2 text-right tabular-nums">{x.count}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

async function Rules({
  t,
  m,
  locale,
  filter,
  passport,
  place,
  href,
  chip,
}: {
  t: ReturnType<typeof getMessages>['admin']['transitRules'];
  m: ReturnType<typeof getMessages>;
  locale: Locale;
  filter: Filter;
  passport: string | null;
  place: string;
  href: (q: Record<string, string | null>) => string;
  chip: (on: boolean) => string;
}) {
  let rows: TransitRule[] = await transitRepo.listTransitRules(getPrisma(), { passport, filter });
  if (place)
    rows = rows.filter(
      (r) => r.airportCode === place || r.countryCode === place || r.areaCode === place,
    );
  return (
    <>
      <div className="mb-3 flex flex-wrap gap-2">
        {FILTERS.map((x) => (
          <Link
            key={x}
            href={href({ filter: x })}
            aria-current={filter === x ? 'true' : undefined}
            className={chip(filter === x)}
          >
            {t.filters[x]}
          </Link>
        ))}
      </div>
      <form method="get" className="mb-5 flex flex-wrap items-end gap-2">
        {filter !== 'all' ? <input type="hidden" name="filter" value={filter} /> : null}
        <label className="text-sm font-medium text-ink-700">
          {t.filters.passport}
          <select
            name="passport"
            defaultValue={passport ?? ''}
            className="mt-1 block min-h-11 rounded-xl bg-surface px-3 text-sm ring-1 ring-ink-200"
          >
            <option value="">{t.filters.allPassports}</option>
            {SUPPORTED_PASSPORTS.map((c) => (
              <option key={c} value={c}>
                {`${regionName(locale, c)} (${c})`}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm font-medium text-ink-700">
          {t.form.place}
          <input
            name="place"
            defaultValue={place}
            maxLength={8}
            placeholder="IST / DE / SCHENGEN"
            className="mt-1 block min-h-11 w-40 rounded-xl bg-surface px-3 text-sm uppercase ring-1 ring-ink-200"
          />
        </label>
        <button className="min-h-11 rounded-xl px-4 text-sm font-semibold text-brand-700 ring-1 ring-ink-200 hover:bg-ink-50">
          {t.filters.apply}
        </button>
      </form>

      {rows.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-ink-200 bg-surface p-10 text-center text-ink-500">
          {t.empty}
        </p>
      ) : (
        <ul className="grid grid-cols-1 gap-3 md:grid-cols-2" data-testid="transit-rules">
          {rows.map((r) => {
            const published = isPublishedTransitRule(r);
            const stale = published && needsReview(r.lastVerifiedAt);
            const flagCode = r.placeKind === 'area' ? 'EU' : (r.countryCode ?? '');
            return (
              <li
                key={r.id}
                data-testid="transit-rule-card"
                className={`min-w-0 rounded-2xl bg-surface p-5 shadow-soft ring-1 ${stale || !published ? 'ring-amber-200' : 'ring-ink-100'}`}
              >
                <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between sm:gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <span
                      aria-hidden
                      className="grid size-11 shrink-0 place-items-center rounded-xl bg-ink-50 text-2xl"
                    >
                      {flagEmoji(flagCode)}
                    </span>
                    <div className="min-w-0">
                      <h2 className="font-semibold break-words">
                        {format(t.line, {
                          passport: r.passportCountryCode,
                          place: placeLabel(r, t.schengen),
                          scenario: t.scenario[r.scenario],
                        })}
                      </h2>
                      <p className="text-sm break-words text-ink-500">
                        {r.type ? t.type[r.type] : t.needsInput}
                        {r.maxHours ? ` · ${format(m.transit.maxHours, { n: r.maxHours })}` : ''}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1 sm:shrink-0 sm:flex-col sm:items-end">
                    {!published && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-800 ring-1 ring-amber-200">
                        <FileWarning className="size-3" aria-hidden />
                        {r.type ? t.draft : t.needsInput}
                      </span>
                    )}
                    {published && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-800 ring-1 ring-emerald-200">
                        {t.published}
                      </span>
                    )}
                    {published ? <FreshnessPill stale={stale} t={m.admin.status} /> : null}
                    {r.reviewReason ? (
                      <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-800 ring-1 ring-amber-200">
                        {t.filters[r.reviewReason as 'source_changed' | 'source_unreachable'] ??
                          r.reviewReason}
                      </span>
                    ) : null}
                  </div>
                </div>
                {r.adminNote && (
                  <p className="mt-3 line-clamp-4 rounded-lg bg-ink-50 px-3 py-2 text-xs [overflow-wrap:anywhere] text-ink-700">
                    {r.adminNote}
                  </p>
                )}
                <p className="mt-3 text-xs text-ink-500">
                  {format(t.form.verified, {
                    date: formatDate(locale, r.lastVerifiedAt),
                    by: r.verifiedBy,
                  })}
                </p>
                <div className="mt-3 flex flex-wrap items-center gap-1 border-t border-ink-100 pt-3">
                  <Link
                    href={`/${locale}/admin/transit-rules/${r.id}`}
                    className="flex min-h-11 items-center gap-1 rounded-lg px-2 text-xs font-semibold text-ink-700 hover:bg-ink-50"
                  >
                    <Pencil className="size-4" aria-hidden /> {m.admin.table.edit}
                  </Link>
                  {r.sourceUrl ? (
                    <a
                      href={r.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex min-h-11 items-center gap-1 rounded-lg px-2 text-xs font-semibold text-ink-500 hover:bg-ink-50"
                    >
                      <ExternalLink className="size-4" aria-hidden /> {m.admin.table.source}
                    </a>
                  ) : null}
                  <form action={deleteTransitRuleAction} className="ml-auto">
                    <input type="hidden" name="id" value={r.id} />
                    <input type="hidden" name="locale" value={locale} />
                    <ConfirmButton
                      message={t.deleteConfirm}
                      className="flex min-h-11 items-center gap-1 rounded-lg px-2 text-xs font-semibold text-rose-600 hover:bg-rose-50"
                    >
                      <Trash2 className="size-4" aria-hidden /> {m.admin.table.delete}
                    </ConfirmButton>
                  </form>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
