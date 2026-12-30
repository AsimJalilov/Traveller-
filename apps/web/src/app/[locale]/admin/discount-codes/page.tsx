import Link from 'next/link';
import { CheckCircle2, ShieldCheck, ShieldOff } from 'lucide-react';
import {
  DISCOUNT_CODE_CATEGORIES,
  DISCOUNT_REPORT_REASONS,
  isDiscountCodeCategory,
} from '@travelapp/core';
import { discountCodeRepo, getPrisma, type discountCodeRepo as Repo } from '@travelapp/db';
import { format, formatDate, getMessages, plural, type Locale } from '@travelapp/i18n';
import { ConfirmButton } from '@/components/admin/confirm-button';
import { PageTitle, Toast, inputCls } from '@/components/admin/ui';
import {
  approveAction,
  deleteAction,
  editBrandAction,
  hideAction,
  rejectAction,
  resolveReportAction,
  suspendAction,
  unhideAction,
  unsuspendAction,
} from './actions';
import { AdminReveal } from './reveal';

export const dynamic = 'force-dynamic';

const QUEUES = ['pending', 'reported', 'autoHidden'] as const;
type Row = Awaited<ReturnType<typeof Repo.adminQueue>>[number];

const btn =
  'inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl px-4 text-sm font-semibold transition';
const primary = `${btn} bg-brand-600 text-on-fill hover:bg-brand-700`;
const secondary = `${btn} bg-surface text-ink-700 ring-1 ring-ink-200 hover:bg-ink-50`;
const danger = `${btn} bg-surface text-rose-700 ring-1 ring-rose-200 hover:bg-rose-50`;
const selectCls = `${inputCls} min-h-11 mt-0`;

export default async function AdminDiscountCodesPage({
  params,
  searchParams,
}: PageProps<'/[locale]/admin/discount-codes'>) {
  const locale = (await params).locale as Locale;
  const sp = await searchParams;
  const m = getMessages(locale);
  const t = m.admin.discountCodes;
  const tc = m.discountCodes;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  const queue = QUEUES.find((q) => q === one(sp.queue)) ?? 'pending';
  const q = one(sp.q)?.trim().slice(0, 80) || null;
  const cat = one(sp.category);
  const category = isDiscountCodeCategory(cat) ? cat : null;
  const poster = one(sp.poster)?.trim() || null;
  const db = getPrisma();
  const [rows, counts] = await Promise.all([
    discountCodeRepo.adminQueue(db, queue, { q, category, poster }),
    discountCodeRepo.adminCounts(db),
  ]);
  const base = `/${locale}/admin/discount-codes`;
  const href = (over: Record<string, string | null>) => {
    const u = new URLSearchParams();
    const all = { queue, q, category, poster, ...over };
    for (const [k, v] of Object.entries(all))
      if (v && !(k === 'queue' && v === 'pending')) u.set(k, v);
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
  const reasonSelect = (label: string) => (
    <label className="block text-sm font-medium text-ink-700">
      {label}
      <select name="reason" className={`${selectCls} mt-1.5`} defaultValue="other">
        {DISCOUNT_REPORT_REASONS.map((r) => (
          <option key={r} value={r}>
            {tc.report.reasons[r]}
          </option>
        ))}
      </select>
    </label>
  );
  const posterAnon = rows.find((r) => r.poster.id === poster)?.poster.anonId;

  const card = (r: Row) => (
    <li
      key={r.id}
      data-code-id={r.id}
      className="rounded-2xl bg-surface p-5 shadow-soft ring-1 ring-ink-100"
    >
      <div className="flex flex-wrap items-center gap-2 text-xs font-semibold tracking-wide text-ink-500 uppercase">
        {tc.categories[r.category]}
        {r.firstThree && (
          <span className="rounded-full bg-amber-50 px-2 py-0.5 text-amber-900 normal-case ring-1 ring-amber-200">
            {t.flags.firstThree}
          </span>
        )}
        {r.tldLike && (
          <span className="rounded-full bg-amber-50 px-2 py-0.5 text-amber-900 normal-case ring-1 ring-amber-200">
            {t.flags.tldLike}
          </span>
        )}
        {r.openReports > 0 && (
          <span className="rounded-full bg-rose-50 px-2 py-0.5 text-rose-800 normal-case ring-1 ring-rose-200">
            {plural(locale, t.flags.reports, r.openReports)}
          </span>
        )}
      </div>
      <h2 className="mt-1 text-lg font-bold break-words text-ink-900">
        {r.brand}{' '}
        <span className="font-mono text-xs font-normal text-ink-500">
          {t.brandKey}: {r.brandKey}
        </span>
      </h2>
      <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-[9rem_1fr]">
        <dt className="font-medium text-ink-500">{tc.card.code}</dt>
        <dd>
          <AdminReveal id={r.id} label={t.revealAudited} />
        </dd>
        <dt className="font-medium text-ink-500">{tc.card.expiry}</dt>
        <dd>{formatDate(locale, new Date(`${r.validUntil}T00:00:00Z`))}</dd>
        <dt className="font-medium text-ink-500">{tc.card.percent}</dt>
        <dd className="font-semibold">{format(tc.percentValue, { n: r.percent })}</dd>
        <dt className="font-medium text-ink-500">{tc.card.conditions}</dt>
        <dd className="whitespace-pre-line break-words">{r.conditions}</dd>
        <dt className="font-medium text-ink-500">{t.kindLabel}</dt>
        <dd>{tc.kind[r.kind]}</dd>
        <dt className="font-medium text-ink-500">{tc.status.label}</dt>
        <dd>{(tc.status as Record<string, string>)[r.status] ?? r.status}</dd>
        <dt className="font-medium text-ink-500">{t.posterLabel}</dt>
        <dd className="flex flex-wrap items-center gap-2">
          <span className="font-mono">{r.poster.anonId}</span>
          {r.poster.phoneVerified && (
            <span className="inline-flex items-center gap-1 text-emerald-800">
              <ShieldCheck aria-hidden className="size-4" />
              {t.phoneVerified}
            </span>
          )}
          {r.poster.suspended && (
            <span className="inline-flex items-center gap-1 text-rose-700">
              <ShieldOff aria-hidden className="size-4" />
              {t.suspendedPill}
            </span>
          )}
          <span className="text-ink-500">
            {format(t.posterCounts, { published: r.poster.published, rejected: r.poster.rejected })}
          </span>
          <Link
            href={href({ poster: r.poster.id })}
            className="font-semibold text-brand-700 hover:underline"
          >
            {t.posterCodes}
          </Link>
        </dd>
        <dt className="font-medium text-ink-500" />
        <dd className="text-xs text-ink-500">
          {format(t.created, { date: formatDate(locale, r.createdAt) })}
        </dd>
      </dl>

      {r.reports.length > 0 && (
        <section className="mt-4 rounded-xl bg-ink-50 p-3">
          <h3 className="text-sm font-semibold">{t.reportsTitle}</h3>
          <ul className="mt-2 space-y-3">
            {r.reports.map((p) => (
              <li key={p.id} className="text-sm">
                <p className="font-medium">
                  {tc.report.reasons[p.reason]} ·{' '}
                  <span className="text-ink-500">{formatDate(locale, p.createdAt)}</span>
                  {p.status !== 'open' && <span className="text-ink-500"> · {p.status}</span>}
                </p>
                {p.details && (
                  <p className="mt-0.5 whitespace-pre-line break-words text-ink-700">{p.details}</p>
                )}
                {p.status === 'open' && (
                  <form
                    action={resolveReportAction}
                    className="mt-2 flex flex-wrap items-end gap-2"
                  >
                    {hidden(p.id)}
                    <label className="block min-w-48 flex-1 text-sm font-medium text-ink-700">
                      {t.resolveNote}
                      <input name="note" maxLength={500} className={`${inputCls} min-h-11`} />
                    </label>
                    <label className="block text-sm font-medium text-ink-700">
                      {t.resolveAction}
                      <select name="action" className={`${selectCls} mt-1.5`}>
                        <option value="dismiss">{t.resolveDismiss}</option>
                        <option value="actioned">{t.resolveActioned}</option>
                      </select>
                    </label>
                    <button type="submit" className={secondary}>
                      {t.actions.resolve}
                    </button>
                  </form>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="mt-4 flex flex-wrap items-start gap-2 border-t border-ink-100 pt-4">
        {r.status === 'pending' && (
          <form action={approveAction}>
            {hidden(r.id)}
            <button type="submit" className={primary}>
              {t.actions.approve}
            </button>
          </form>
        )}
        {r.status === 'hidden' && (
          <form action={unhideAction}>
            {hidden(r.id)}
            <button type="submit" className={primary}>
              {t.actions.unhide}
            </button>
          </form>
        )}
        <details className="group">
          <summary
            className={`${secondary} cursor-pointer list-none [&::-webkit-details-marker]:hidden`}
          >
            {t.actions.editBrand}
          </summary>
          <form action={editBrandAction} className="mt-2 flex flex-wrap items-end gap-2">
            {hidden(r.id)}
            <label className="block text-sm font-medium text-ink-700">
              {tc.fields.brand}
              <input
                name="brand"
                defaultValue={r.brand}
                maxLength={40}
                required
                className={`${inputCls} min-h-11`}
              />
            </label>
            <button type="submit" className={secondary}>
              {t.actions.saveBrand}
            </button>
          </form>
        </details>
        {r.status !== 'rejected' && (
          <details>
            <summary
              className={`${secondary} cursor-pointer list-none [&::-webkit-details-marker]:hidden`}
            >
              {t.actions.reject}
            </summary>
            <form action={rejectAction} className="mt-2 flex flex-wrap items-end gap-2">
              {hidden(r.id)}
              {reasonSelect(t.rejectReasonLabel)}
              <button type="submit" className={danger}>
                {t.actions.reject}
              </button>
            </form>
          </details>
        )}
        {r.status === 'published' && (
          <details>
            <summary
              className={`${secondary} cursor-pointer list-none [&::-webkit-details-marker]:hidden`}
            >
              {t.actions.hide}
            </summary>
            <form action={hideAction} className="mt-2 flex flex-wrap items-end gap-2">
              {hidden(r.id)}
              {reasonSelect(t.hideReasonLabel)}
              <button type="submit" className={secondary}>
                {t.actions.hide}
              </button>
            </form>
          </details>
        )}
        <form action={deleteAction}>
          {hidden(r.id)}
          <ConfirmButton message={t.deleteConfirm} className={danger}>
            {t.actions.delete}
          </ConfirmButton>
        </form>
        {r.poster.suspended ? (
          <form action={unsuspendAction}>
            {hidden(r.poster.id)}
            <button type="submit" className={secondary}>
              {t.actions.unsuspend}
            </button>
          </form>
        ) : (
          <details>
            <summary
              className={`${danger} cursor-pointer list-none [&::-webkit-details-marker]:hidden`}
            >
              {t.actions.suspend}
            </summary>
            <form action={suspendAction} className="mt-2 flex flex-wrap items-end gap-2">
              {hidden(r.poster.id)}
              <label className="block min-w-48 text-sm font-medium text-ink-700">
                {t.suspendReasonLabel}
                <input name="reason" required maxLength={500} className={`${inputCls} min-h-11`} />
              </label>
              <button type="submit" className={danger}>
                {t.actions.suspend}
              </button>
            </form>
          </details>
        )}
      </div>
    </li>
  );

  return (
    <>
      <PageTitle title={t.title} />
      <Toast kind={one(sp.toast)} t={t.toast} />
      <nav aria-label={t.queues.label} className="mb-4 flex gap-2 overflow-x-auto pb-1">
        {QUEUES.map((k) => (
          <Link
            key={k}
            href={href({ queue: k })}
            aria-current={queue === k ? 'page' : undefined}
            className={tab(queue === k)}
          >
            {`${t.queues[k]} (${counts[k]})`}
          </Link>
        ))}
      </nav>
      <form method="get" action={base} className="mb-5 flex flex-wrap items-end gap-3">
        {queue !== 'pending' && <input type="hidden" name="queue" value={queue} />}
        {poster && <input type="hidden" name="poster" value={poster} />}
        <label className="block min-w-56 flex-1 text-sm font-medium text-ink-700">
          {t.searchLabel}
          <input
            type="search"
            name="q"
            defaultValue={q ?? ''}
            maxLength={80}
            className={`${inputCls} min-h-11`}
          />
        </label>
        <label className="block text-sm font-medium text-ink-700">
          {t.categoryLabel}
          <select name="category" defaultValue={category ?? ''} className={`${selectCls} mt-1.5`}>
            <option value="">{t.allCategories}</option>
            {DISCOUNT_CODE_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {tc.categories[c]}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" className={secondary}>
          {t.filter}
        </button>
      </form>
      {poster && (
        <p className="mb-4 flex flex-wrap items-center gap-2 text-sm">
          {format(t.posterFilter, { poster: posterAnon ?? `U-${poster.slice(-6).toUpperCase()}` })}
          <Link
            href={href({ poster: null })}
            className="font-semibold text-brand-700 hover:underline"
          >
            {t.clearPoster}
          </Link>
        </p>
      )}
      {rows.length === 0 ? (
        <p className="flex items-center justify-center gap-2 rounded-2xl border border-dashed border-ink-200 bg-surface p-10 text-center text-ink-500">
          <CheckCircle2 aria-hidden className="size-5" />
          {t.empty}
        </p>
      ) : (
        <ul aria-label={format(t.caption, { queue: t.queues[queue] })} className="space-y-4">
          {rows.map(card)}
        </ul>
      )}
    </>
  );
}
