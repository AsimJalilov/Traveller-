import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, Copy, ExternalLink, Trash2 } from 'lucide-react';
import { SUPPORTED_PASSPORTS, isPublishedTransitRule } from '@travelapp/core';
import { getPrisma, transitRepo } from '@travelapp/db';
import {
  format,
  formatDate,
  getMessages,
  languageName,
  regionName,
  type Locale,
} from '@travelapp/i18n';
import { ConfirmButton } from '@/components/admin/confirm-button';
import { TransitRuleEditor } from '@/components/admin/transit-rule-editor';
import { PageTitle, Toast } from '@/components/admin/ui';
import { requireStaff } from '@/lib/auth/session';
import { deleteTransitRuleAction, duplicateTransitRuleAction } from '../actions';
import { placeLabel, ruleValues } from '../helpers';

export const dynamic = 'force-dynamic';

export default async function EditTransitRulePage({
  params,
  searchParams,
}: PageProps<'/[locale]/admin/transit-rules/[id]'>) {
  const { locale: l, id } = await params;
  const locale = l as Locale;
  await requireStaff();
  const sp = await searchParams;
  const r = await transitRepo.getTransitRule(getPrisma(), id);
  if (!r) notFound();
  const m = getMessages(locale);
  const t = m.admin.transitRules;
  const published = isPublishedTransitRule(r);
  const btn = 'inline-flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-sm font-semibold';
  return (
    <>
      <Link
        href={`/${locale}/admin/transit-rules`}
        className="-ml-3 mb-2 inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-sm font-medium text-ink-500 hover:bg-surface"
      >
        <ArrowLeft aria-hidden className="size-4" /> {t.title}
      </Link>
      <PageTitle title={t.editTitle} />
      <Toast kind={typeof sp.toast === 'string' ? sp.toast : undefined} t={m.admin.toast} />
      {typeof sp.duplicated === 'string' ? (
        <p
          role="status"
          className="mb-4 rounded-xl bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800 ring-1 ring-emerald-200"
        >
          {format(t.form.duplicated, { n: Number(sp.duplicated) || 0 })}
        </p>
      ) : null}
      <p className="mb-4 flex flex-wrap items-center gap-2 text-sm text-ink-700">
        <span className="font-bold">
          {format(t.line, {
            passport: r.passportCountryCode,
            place: placeLabel(r, t.schengen),
            scenario: t.scenario[r.scenario],
          })}
        </span>
        <span
          className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ${
            published
              ? 'bg-emerald-50 text-emerald-800 ring-emerald-200'
              : 'bg-amber-50 text-amber-900 ring-amber-200'
          }`}
        >
          {published ? t.published : t.draft}
        </span>
        <span className="text-xs text-ink-500">
          {format(t.form.verified, {
            date: formatDate(locale, r.lastVerifiedAt),
            by: r.verifiedBy,
          })}
        </span>
        {r.reviewReason && r.reviewSince ? (
          <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-900 ring-1 ring-amber-200">
            {format(t.form.review, {
              reason:
                t.filters[r.reviewReason as 'source_changed' | 'source_unreachable'] ??
                r.reviewReason,
              date: formatDate(locale, r.reviewSince),
            })}
          </span>
        ) : null}
        {r.sourceUrl ? (
          <a
            href={r.sourceUrl}
            target="_blank"
            rel="noopener noreferrer"
            className={`${btn} text-brand-700`}
          >
            <ExternalLink aria-hidden className="size-4" /> {m.admin.table.source}
          </a>
        ) : null}
      </p>
      <TransitRuleEditor
        t={t}
        locale={locale}
        initial={ruleValues(r, published)}
        passports={SUPPORTED_PASSPORTS.map((c) => ({ code: c, name: regionName(locale, c) }))}
        visaNames={{ ...m.visaList.visaNames, EEA: m.transit.held.EEA }}
        langNames={Object.fromEntries(
          ['az', 'en', 'ru', 'tr'].map((x) => [x, languageName(locale, x)]),
        )}
      />

      <section
        aria-labelledby="tr-dup"
        className="mt-6 space-y-3 rounded-2xl bg-surface p-5 shadow-soft ring-1 ring-ink-100"
      >
        <h2 id="tr-dup" className="text-base font-bold text-label">
          {t.form.duplicate}
        </h2>
        <p className="text-xs text-ink-500">{t.form.duplicateHint}</p>
        <form action={duplicateTransitRuleAction} className="space-y-3">
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="id" value={r.id} />
          <div className="flex flex-wrap gap-x-4">
            {SUPPORTED_PASSPORTS.filter((c) => c !== r.passportCountryCode).map((c) => (
              <label key={c} className="flex min-h-11 items-center gap-2 text-sm text-label">
                <input type="checkbox" name="passports" value={c} className="size-4" />
                {`${regionName(locale, c)} (${c})`}
              </label>
            ))}
          </div>
          <button className={`${btn} text-ink-700 ring-1 ring-ink-200 hover:bg-ink-50`}>
            <Copy aria-hidden className="size-4" /> {t.form.duplicate}
          </button>
        </form>
      </section>

      <form action={deleteTransitRuleAction} className="mt-6">
        <input type="hidden" name="locale" value={locale} />
        <input type="hidden" name="id" value={r.id} />
        <ConfirmButton
          message={t.deleteConfirm}
          className={`${btn} text-rose-700 ring-1 ring-rose-200`}
        >
          <Trash2 aria-hidden className="size-4" /> {m.admin.table.delete}
        </ConfirmButton>
      </form>
    </>
  );
}
