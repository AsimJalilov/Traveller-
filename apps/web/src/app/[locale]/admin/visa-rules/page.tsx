import Link from 'next/link';
import { CheckCheck, ExternalLink, Pencil, Plus, Trash2 } from 'lucide-react';
import {
  SUPPORTED_PASSPORTS,
  VISA_TYPES,
  flagEmoji,
  needsReview,
  type VisaType,
} from '@travelapp/core';
import { adminRepo, getPrisma } from '@travelapp/db';
import { format, formatDate, getMessages, plural, regionName, type Locale } from '@travelapp/i18n';
import { ConfirmButton } from '@/components/admin/confirm-button';
import { FreshnessPill, PageTitle, PrimaryLink, Toast, inputCls } from '@/components/admin/ui';
import { VisaBadge } from '@/components/visa-badge';
import { deleteVisaRule, markVisaRuleVerified } from '../actions';

export const dynamic = 'force-dynamic';

const str = (v: string | string[] | undefined) => (typeof v === 'string' ? v : undefined);

export default async function VisaRulesPage({
  params,
  searchParams,
}: PageProps<'/[locale]/admin/visa-rules'>) {
  const locale = (await params).locale as Locale;
  const sp = await searchParams;
  const all = getMessages(locale);
  const t = all.admin;

  const passport = str(sp.passport);
  const type = str(sp.type);
  const filter = {
    passport: SUPPORTED_PASSPORTS.includes(passport as never) ? passport : undefined,
    type: VISA_TYPES.includes(type as VisaType) ? (type as VisaType) : undefined,
    staleOnly: sp.stale === '1',
    q: str(sp.q),
    page: Number(str(sp.page) ?? 1) || 1,
  };
  const { items, total, page, pageCount } = await adminRepo.listVisaRules(getPrisma(), filter);

  const qs = new URLSearchParams(
    Object.entries({
      passport: filter.passport,
      type: filter.type,
      stale: filter.staleOnly ? '1' : undefined,
      q: filter.q,
    }).filter(([, v]) => v) as [string, string][],
  );
  const pageHref = (p: number) =>
    `/${locale}/admin/visa-rules?${new URLSearchParams([...qs, ['page', String(p)]])}`;
  const returnTo = `/${locale}/admin/visa-rules?${new URLSearchParams([...qs, ['page', String(page)]])}`;

  return (
    <>
      <PageTitle
        title={t.nav.visaRules}
        action={
          <PrimaryLink href={`/${locale}/admin/visa-rules/new`}>
            <Plus className="size-4" aria-hidden /> {t.form.newRule}
          </PrimaryLink>
        }
      />
      <Toast kind={str(sp.toast)} t={t.toast} />

      <form className="mb-4 grid gap-2 rounded-2xl bg-surface p-3 ring-1 ring-ink-100 sm:grid-cols-2 lg:grid-cols-[minmax(12rem,1fr)_auto_auto_auto_auto]">
        <input
          name="q"
          defaultValue={filter.q}
          placeholder={t.filters.search}
          aria-label={t.filters.search}
          className={`${inputCls} mt-0`}
        />
        <select
          name="passport"
          defaultValue={filter.passport ?? ''}
          aria-label={t.table.passport}
          className={`${inputCls} mt-0`}
        >
          <option value="">{t.filters.allPassports}</option>
          {SUPPORTED_PASSPORTS.map((c) => (
            <option key={c} value={c}>
              {flagEmoji(c)} {regionName(locale, c)}
            </option>
          ))}
        </select>
        <select
          name="type"
          defaultValue={filter.type ?? ''}
          aria-label={t.table.type}
          className={`${inputCls} mt-0`}
        >
          <option value="">{t.filters.allTypes}</option>
          {VISA_TYPES.map((v) => (
            <option key={v} value={v}>
              {all.visaType[v]}
            </option>
          ))}
        </select>
        <label className="flex min-h-11 items-center gap-2 px-2 text-sm text-ink-700 lg:min-h-0">
          <input
            type="checkbox"
            name="stale"
            value="1"
            defaultChecked={filter.staleOnly}
            className="size-4 accent-brand-600"
          />
          {t.filters.staleOnly}
        </label>
        <div className="flex gap-2">
          <button className="min-h-11 rounded-xl bg-ink-900 px-4 text-sm font-semibold text-on-fill hover:bg-ink-700 lg:min-h-10">
            {t.filters.apply}
          </button>
          <Link
            href={`/${locale}/admin/visa-rules`}
            className="inline-flex min-h-11 items-center rounded-xl px-3 text-sm text-ink-500 hover:bg-ink-50 lg:min-h-10"
          >
            {t.filters.reset}
          </Link>
        </div>
      </form>

      <p className="mb-2 text-sm text-ink-500">{plural(locale, t.table.total, total)}</p>

      {items.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-ink-200 bg-surface p-10 text-center text-ink-500">
          {t.table.empty}
        </p>
      ) : (
        <div className="rounded-2xl bg-surface shadow-soft ring-1 ring-ink-100 md:overflow-x-auto">
          {/* Phones: one card per rule (header row hidden); md+: table, first column sticky. */}
          <table className="w-full text-left text-sm max-md:block md:min-w-[56rem]">
            <thead className="border-b border-ink-100 text-xs tracking-wide text-ink-500 uppercase max-md:sr-only">
              <tr>
                <th className="bg-surface px-4 py-3 font-semibold md:sticky md:left-0 md:z-10 md:shadow-[inset_-1px_0_0_var(--color-ink-100)]">
                  {t.table.destination}
                </th>
                <th className="px-4 py-3 font-semibold">{t.table.passport}</th>
                <th className="px-4 py-3 font-semibold">{t.table.type}</th>
                <th className="px-4 py-3 font-semibold">{t.table.maxStay}</th>
                <th className="px-4 py-3 font-semibold">{t.table.verified}</th>
                <th className="px-4 py-3 text-right font-semibold">{t.table.actions}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-100 max-md:block">
              {items.map((r) => {
                const stale = needsReview(r.lastVerifiedAt);
                return (
                  <tr
                    key={r.id}
                    className={`max-md:flex max-md:flex-wrap max-md:items-center max-md:gap-x-3 max-md:gap-y-2 max-md:p-4 ${stale ? 'bg-amber-50' : 'bg-surface'}`}
                  >
                    <td
                      className={`px-4 py-3 font-medium max-md:w-full max-md:p-0 max-md:text-base md:sticky md:left-0 md:z-10 md:shadow-[inset_-1px_0_0_var(--color-ink-100)] ${stale ? 'bg-amber-50' : 'bg-surface'}`}
                    >
                      <span className="mr-2" aria-hidden>
                        {flagEmoji(r.destinationCode)}
                      </span>
                      {regionName(locale, r.destinationCode)}
                    </td>
                    <td className="px-4 py-3 text-ink-500 max-md:p-0">
                      <span className="sr-only md:hidden">{t.table.passport}: </span>
                      {flagEmoji(r.passportCountryCode)} {r.passportCountryCode}
                    </td>
                    <td className="px-4 py-3 max-md:p-0">
                      <VisaBadge type={r.type} label={all.visaType[r.type]} />
                    </td>
                    <td className="px-4 py-3 text-ink-700 max-md:p-0">
                      <span className="md:hidden">{t.table.maxStay}: </span>
                      {r.maxStayDays ?? '—'}
                    </td>
                    <td className="px-4 py-3 max-md:w-full max-md:p-0">
                      <div className="flex flex-col items-start gap-1">
                        <FreshnessPill stale={stale} t={t.status} />
                        <span className="text-xs text-ink-500">
                          {formatDate(locale, r.lastVerifiedAt)} · {r.verifiedBy}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3 max-md:w-full max-md:p-0">
                      <div className="flex items-center justify-end gap-1 max-md:justify-start">
                        <a
                          href={r.sourceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          title={t.table.source}
                          aria-label={t.table.source}
                          className="inline-grid size-11 place-items-center rounded-lg text-ink-500 hover:bg-ink-50 hover:text-brand-600 lg:size-9"
                        >
                          <ExternalLink className="size-4" />
                        </a>
                        <form action={markVisaRuleVerified}>
                          <input type="hidden" name="id" value={r.id} />
                          <input type="hidden" name="locale" value={locale} />
                          <input type="hidden" name="returnTo" value={returnTo} />
                          <button
                            title={t.table.markVerifiedHint}
                            className="flex min-h-11 items-center gap-1 rounded-lg px-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-50 lg:min-h-9"
                          >
                            <CheckCheck className="size-4" aria-hidden /> {t.table.markVerified}
                          </button>
                        </form>
                        <Link
                          href={`/${locale}/admin/visa-rules/${r.id}`}
                          title={t.table.edit}
                          aria-label={t.table.edit}
                          className="inline-grid size-11 place-items-center rounded-lg text-ink-500 hover:bg-ink-50 hover:text-ink-900 lg:size-9"
                        >
                          <Pencil className="size-4" />
                        </Link>
                        <form action={deleteVisaRule}>
                          <input type="hidden" name="id" value={r.id} />
                          <input type="hidden" name="locale" value={locale} />
                          <ConfirmButton
                            message={t.table.confirmDelete}
                            className="inline-grid size-11 place-items-center rounded-lg text-ink-500 hover:bg-rose-50 hover:text-rose-600 lg:size-9"
                          >
                            <Trash2 className="size-4" aria-label={t.table.delete} />
                          </ConfirmButton>
                        </form>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {pageCount > 1 && (
        <nav className="mt-4 flex items-center justify-between text-sm">
          {page > 1 ? (
            <Link
              href={pageHref(page - 1)}
              className="inline-flex min-h-11 items-center rounded-lg px-3 hover:bg-surface"
            >
              {t.table.prev}
            </Link>
          ) : (
            <span />
          )}
          <span className="text-ink-500">{format(t.table.page, { page, pages: pageCount })}</span>
          {page < pageCount ? (
            <Link
              href={pageHref(page + 1)}
              className="inline-flex min-h-11 items-center rounded-lg px-3 hover:bg-surface"
            >
              {t.table.next}
            </Link>
          ) : (
            <span />
          )}
        </nav>
      )}
    </>
  );
}
