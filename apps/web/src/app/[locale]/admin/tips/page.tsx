import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ShieldOff } from 'lucide-react';
import {
  TRAVEL_TIP_CATEGORIES,
  TRAVEL_TIP_REPORT_REASONS,
  isTravelTipCategory,
} from '@travelapp/core';
import { getPrisma, travelTipRepo } from '@travelapp/db';
import { format, formatDate, getMessages, plural, regionName, type Locale } from '@travelapp/i18n';
import { ConfirmButton } from '@/components/admin/confirm-button';
import { PageTitle, Toast, inputCls } from '@/components/admin/ui';
import { countryOptions } from '@/lib/admin';
import { travelTipsEnabled } from '@/lib/travel-tips';
import {
  deleteTipAdminAction,
  dismissTipAction,
  fixTipAction,
  hideTipAction,
  liftTipAuthorAction,
  resolveTipReportAction,
  suspendTipAuthorAction,
  unhideTipAction,
} from './actions';

export const dynamic = 'force-dynamic';

const QUEUES = ['reported', 'hidden'] as const;
type Row = Awaited<ReturnType<typeof travelTipRepo.adminQueue>>[number];

const btn =
  'inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl px-4 text-sm font-semibold transition';
const primary = `${btn} bg-brand-600 text-on-fill hover:bg-brand-700`;
const secondary = `${btn} bg-surface text-ink-700 ring-1 ring-ink-200 hover:bg-ink-50`;
const danger = `${btn} bg-surface text-rose-700 ring-1 ring-rose-200 hover:bg-rose-50`;
const selectCls = `${inputCls} min-h-11 mt-0`;

export default async function AdminTipsPage({
  params,
  searchParams,
}: PageProps<'/[locale]/admin/tips'>) {
  const locale = (await params).locale as Locale;
  if (!travelTipsEnabled()) notFound();
  const sp = await searchParams;
  const m = getMessages(locale);
  const t = m.admin.tips;
  const tt = m.tips;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  const queue = QUEUES.find((q) => q === one(sp.queue)) ?? 'reported';
  const q = one(sp.q)?.trim().slice(0, 80) || null;
  const cat = one(sp.category);
  const category = isTravelTipCategory(cat) ? cat : null;
  const ctry = one(sp.country)?.toUpperCase();
  const country = ctry && /^[A-Z]{2}$/.test(ctry) ? ctry : null;
  const db = getPrisma();
  const [rows, counts, countries] = await Promise.all([
    travelTipRepo.adminQueue(db, queue, { q, category, country }),
    travelTipRepo.adminCounts(db),
    countryOptions(locale),
  ]);
  const base = `/${locale}/admin/tips`;
  const href = (over: Record<string, string | null>) => {
    const u = new URLSearchParams();
    const all = { queue, q, category, country, ...over };
    for (const [k, v] of Object.entries(all))
      if (v && !(k === 'queue' && v === 'reported')) u.set(k, v);
    const s = u.toString();
    return `${base}${s ? `?${s}` : ''}`;
  };
  const ret = href({});
  const tab = (active: boolean) =>
    `inline-flex min-h-11 shrink-0 items-center rounded-full px-4 text-sm font-semibold ring-1 transition ${active ? 'bg-ink-900 text-on-fill ring-ink-900' : 'bg-surface text-ink-700 ring-ink-200 hover:ring-ink-400'}`;
  const hidden = (id: string) => (
    <>
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="return" value={ret} />
    </>
  );
  const toast = one(sp.toast);

  const card = (r: Row) => (
    <li
      key={r.id}
      data-tip-id={r.id}
      className="rounded-2xl bg-surface p-5 shadow-soft ring-1 ring-ink-100"
    >
      <div className="flex flex-wrap items-center gap-2 text-xs font-semibold tracking-wide text-ink-500 uppercase">
        {tt.categories[r.category]} · {regionName(locale, r.countryCode)}
        {r.city ? ` · ${r.city}` : ''}
        {r.openReports > 0 && (
          <span className="rounded-full bg-rose-50 px-2 py-0.5 text-rose-800 normal-case ring-1 ring-rose-200">
            {plural(locale, t.reports, r.openReports)}
          </span>
        )}
        {r.status === 'hidden' && (
          <span className="rounded-full bg-amber-50 px-2 py-0.5 text-amber-900 normal-case ring-1 ring-amber-200">
            {r.statusReason === 'auto' ? t.statusAuto : t.statusAdmin}
          </span>
        )}
      </div>
      <h2 className="mt-1 text-lg font-bold break-words text-ink-900">
        <Link href={`/${locale}/tips/${r.id}`} className="hover:underline" lang={r.language}>
          {r.title}
        </Link>
      </h2>
      <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-[9rem_1fr]">
        <dt className="text-ink-500">{t.author}</dt>
        <dd className="flex flex-wrap items-center gap-2 text-ink-900">
          {r.author.displayName}
          {r.author.suspended && (
            <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2 py-0.5 text-xs font-semibold text-rose-800 ring-1 ring-rose-200">
              <ShieldOff aria-hidden className="size-3.5" />
              {t.suspendedPill}
            </span>
          )}
        </dd>
      </dl>
      <p className="mt-2 text-sm text-ink-500">
        {format(t.checkedBy, {
          source: r.topicCheckedBy === 'claude' ? t.sourceClaude : t.sourceKeywords,
        })}{' '}
        · {format(t.opened, { date: formatDate(locale, r.statusChangedAt) })} ·{' '}
        {plural(locale, tt.card.helpfulCount, r.helpfulCount)}
      </p>
      <details className="mt-3">
        <summary className="inline-flex min-h-11 cursor-pointer items-center text-sm font-semibold text-brand-700">
          {t.fullText}
        </summary>
        <p
          lang={r.language}
          className="mt-2 text-sm leading-6 break-words whitespace-pre-line text-ink-900"
        >
          {r.body}
        </p>
      </details>
      {r.reports.length > 0 && (
        <div className="mt-3">
          <h3 className="text-sm font-semibold text-ink-900">{t.reportsTitle}</h3>
          <ul className="mt-2 space-y-2">
            {r.reports.map((x) => (
              <li key={x.id} className="rounded-xl bg-ink-50 px-3 py-2 text-sm">
                <p className="font-semibold text-ink-900">
                  {tt.reportReasons[x.reason]}{' '}
                  <span className="font-normal text-ink-500">
                    · {formatDate(locale, x.createdAt)} · {x.status}
                  </span>
                </p>
                {x.details && <p className="mt-1 break-words text-ink-700">{x.details}</p>}
                {x.resolutionNote && <p className="mt-1 text-ink-500">{x.resolutionNote}</p>}
                {x.status === 'open' && (
                  <form
                    action={resolveTipReportAction}
                    className="mt-2 flex flex-wrap items-end gap-2"
                  >
                    {hidden(x.id)}
                    <label className="min-w-0 flex-1 text-sm text-ink-700">
                      {t.note}
                      <input name="note" className={`${selectCls} mt-1`} maxLength={500} />
                    </label>
                    <button className={secondary}>{t.resolve}</button>
                  </form>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="mt-4 flex flex-wrap gap-2">
        {(r.status === 'published' || r.statusReason === 'auto') && r.openReports > 0 && (
          <form action={dismissTipAction}>
            {hidden(r.id)}
            <button className={primary}>{t.dismiss}</button>
          </form>
        )}
        {r.status === 'hidden' && (
          <form action={unhideTipAction}>
            {hidden(r.id)}
            <button className={secondary}>{t.unhide}</button>
          </form>
        )}
        <form action={deleteTipAdminAction}>
          {hidden(r.id)}
          <ConfirmButton message={t.deleteConfirm} className={danger}>
            {t.delete}
          </ConfirmButton>
        </form>
      </div>
      <div className="mt-4 grid gap-3 lg:grid-cols-3">
        {r.status === 'published' && (
          <form action={hideTipAction} className="space-y-2 rounded-xl bg-ink-50 p-3">
            {hidden(r.id)}
            <label className="block text-sm font-medium text-ink-700">
              {t.hideReason}
              <select name="reason" className={`${selectCls} mt-1.5`} defaultValue="other">
                {TRAVEL_TIP_REPORT_REASONS.map((x) => (
                  <option key={x} value={x}>
                    {tt.reportReasons[x]}
                  </option>
                ))}
              </select>
            </label>
            <button className={secondary}>{t.hide}</button>
          </form>
        )}
        <form action={fixTipAction} className="space-y-2 rounded-xl bg-ink-50 p-3">
          {hidden(r.id)}
          <label className="block text-sm font-medium text-ink-700">
            {tt.filters.category}
            <select name="category" className={`${selectCls} mt-1.5`} defaultValue={r.category}>
              {TRAVEL_TIP_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {tt.categories[c]}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm font-medium text-ink-700">
            {tt.filters.city}
            <input
              name="city"
              defaultValue={r.city ?? ''}
              className={`${selectCls} mt-1.5`}
              maxLength={60}
            />
          </label>
          <button className={secondary}>{t.fix}</button>
        </form>
        {r.author.suspended ? (
          <form action={liftTipAuthorAction} className="space-y-2 rounded-xl bg-ink-50 p-3">
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="id" value={r.author.id} />
            <input type="hidden" name="return" value={ret} />
            <button className={secondary}>{t.lift}</button>
          </form>
        ) : (
          <form action={suspendTipAuthorAction} className="space-y-2 rounded-xl bg-ink-50 p-3">
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="id" value={r.author.id} />
            <input type="hidden" name="return" value={ret} />
            <label className="block text-sm font-medium text-ink-700">
              {t.suspendReason}
              <input name="note" className={`${selectCls} mt-1.5`} maxLength={500} />
            </label>
            <ConfirmButton message={t.suspend} className={danger}>
              {t.suspend}
            </ConfirmButton>
          </form>
        )}
      </div>
    </li>
  );

  return (
    <div>
      <PageTitle title={t.title} />
      {toast === 'error' ? (
        <p
          role="alert"
          className="mb-5 rounded-xl bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800 ring-1 ring-rose-200"
        >
          {t.error}
        </p>
      ) : (
        <Toast kind={toast} t={{ ok: t.ok }} />
      )}
      <nav aria-label={t.queuesLabel} className="-mx-4 overflow-x-auto px-4">
        <ul className="flex gap-2">
          <li>
            <Link
              href={href({ queue: 'reported' })}
              aria-current={queue === 'reported' ? 'page' : undefined}
              className={tab(queue === 'reported')}
            >
              {`${t.reported} (${counts.reported})`}
            </Link>
          </li>
          <li>
            <Link
              href={href({ queue: 'hidden' })}
              aria-current={queue === 'hidden' ? 'page' : undefined}
              className={tab(queue === 'hidden')}
            >
              {`${t.hidden} (${counts.hidden})`}
            </Link>
          </li>
        </ul>
      </nav>
      <form
        method="get"
        action={base}
        className="mt-4 grid gap-3 sm:grid-cols-[1fr_12rem_12rem_auto] sm:items-end"
      >
        {queue !== 'reported' && <input type="hidden" name="queue" value={queue} />}
        <label className="block text-sm font-medium text-ink-700">
          {t.searchLabel}
          <input name="q" defaultValue={q ?? ''} className={`${selectCls} mt-1.5`} />
        </label>
        <label className="block text-sm font-medium text-ink-700">
          {tt.filters.country}
          <select name="country" defaultValue={country ?? ''} className={`${selectCls} mt-1.5`}>
            <option value="">{t.allCountries}</option>
            {countries.map((c) => (
              <option key={c.code} value={c.code}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm font-medium text-ink-700">
          {tt.filters.category}
          <select name="category" defaultValue={category ?? ''} className={`${selectCls} mt-1.5`}>
            <option value="">{t.allCategories}</option>
            {TRAVEL_TIP_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {tt.categories[c]}
              </option>
            ))}
          </select>
        </label>
        <button className={secondary}>{t.filter}</button>
      </form>
      {rows.length === 0 ? (
        <p className="mt-6 rounded-2xl bg-surface p-6 text-center text-ink-700 shadow-soft ring-1 ring-ink-100">
          {t.empty}
        </p>
      ) : (
        <ul className="mt-6 space-y-4">{rows.map(card)}</ul>
      )}
    </div>
  );
}
