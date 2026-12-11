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

      <form className="mb-4 grid gap-2 rounded-2xl bg-white p-3 ring-1 ring-ink-100 sm:grid-cols-[1fr_auto_auto_auto_auto]">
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
        <label className="flex items-center gap-2 px-2 text-sm text-ink-700">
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
          <button className="rounded-xl bg-ink-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-ink-700">
            {t.filters.apply}
          </button>
          <Link
            href={`/${locale}/admin/visa-rules`}
            className="rounded-xl px-3 py-2.5 text-sm text-ink-500 hover:bg-ink-50"
          >
            {t.filters.reset}
          </Link>
        </div>
      </form>

      <p className="mb-2 text-sm text-ink-500">{plural(locale, t.table.total, total)}</p>

      {items.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-ink-200 bg-white p-10 text-center text-ink-500">
          {t.table.empty}
        </p>
      ) : (
        <div className="overflow-x-auto rounded-2xl bg-white shadow-soft ring-1 ring-ink-100">
          <table className="w-full min-w-[56rem] text-left text-sm">
            <thead className="border-b border-ink-100 text-xs tracking-wide text-ink-500 uppercase">
              <tr>
                <th className="px-4 py-3 font-semibold">{t.table.destination}</th>
                <th className="px-4 py-3 font-semibold">{t.table.passport}</th>
                <th className="px-4 py-3 font-semibold">{t.table.type}</th>
                <th className="px-4 py-3 font-semibold">{t.table.maxStay}</th>
                <th className="px-4 py-3 font-semibold">{t.table.verified}</th>
                <th className="px-4 py-3 text-right font-semibold">{t.table.actions}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-100">
              {items.map((r) => {
                const stale = needsReview(r.lastVerifiedAt);
                return (
                  <tr key={r.id} className={stale ? 'bg-amber-50/40' : undefined}>
                    <td className="px-4 py-3 font-medium">
                      <span className="mr-2" aria-hidden>
                        {flagEmoji(r.destinationCode)}
                      </span>
                      {regionName(locale, r.destinationCode)}
                    </td>
                    <td className="px-4 py-3 text-ink-500">
                      {flagEmoji(r.passportCountryCode)} {r.passportCountryCode}
                    </td>
                    <td className="px-4 py-3">
                      <VisaBadge type={r.type} label={all.visaType[r.type]} />
                    </td>
                    <td className="px-4 py-3 text-ink-700">{r.maxStayDays ?? '—'}</td>
                    <td className="px-4 py-3">
                      <div className="flex flex-col items-start gap-1">
                        <FreshnessPill stale={stale} t={t.status} />
                        <span className="text-xs text-ink-500">
                          {formatDate(locale, r.lastVerifiedAt)} · {r.verifiedBy}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1">
                        <a
                          href={r.sourceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          title={t.table.source}
                          aria-label={t.table.source}
                          className="rounded-lg p-2 text-ink-400 hover:bg-ink-50 hover:text-brand-600"
                        >
                          <ExternalLink className="size-4" />
                        </a>
                        <form action={markVisaRuleVerified}>
                          <input type="hidden" name="id" value={r.id} />
                          <input type="hidden" name="locale" value={locale} />
                          <input type="hidden" name="returnTo" value={returnTo} />
                          <button
                            title={t.table.markVerifiedHint}
                            className="flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-50"
                          >
                            <CheckCheck className="size-4" aria-hidden /> {t.table.markVerified}
                          </button>
                        </form>
                        <Link
                          href={`/${locale}/admin/visa-rules/${r.id}`}
                          title={t.table.edit}
                          aria-label={t.table.edit}
                          className="rounded-lg p-2 text-ink-500 hover:bg-ink-50 hover:text-ink-900"
                        >
                          <Pencil className="size-4" />
                        </Link>
                        <form action={deleteVisaRule}>
                          <input type="hidden" name="id" value={r.id} />
                          <input type="hidden" name="locale" value={locale} />
                          <ConfirmButton
                            message={t.table.confirmDelete}
                            className="rounded-lg p-2 text-ink-400 hover:bg-rose-50 hover:text-rose-600"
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
            <Link href={pageHref(page - 1)} className="rounded-lg px-3 py-2 hover:bg-white">
              {t.table.prev}
            </Link>
          ) : (
            <span />
          )}
          <span className="text-ink-500">{format(t.table.page, { page, pages: pageCount })}</span>
          {page < pageCount ? (
            <Link href={pageHref(page + 1)} className="rounded-lg px-3 py-2 hover:bg-white">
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
