import Link from 'next/link';
import { CheckCheck, ExternalLink, FileWarning, Pencil, Plus, Trash2 } from 'lucide-react';
import { INSURANCE_REQUIREMENT_DRAFT, flagEmoji, needsReview } from '@travelapp/core';
import { getPrisma, insuranceRepo } from '@travelapp/db';
import {
  format,
  formatDate,
  formatMoney,
  getMessages,
  regionName,
  type Locale,
} from '@travelapp/i18n';
import { ConfirmButton } from '@/components/admin/confirm-button';
import { FreshnessPill, PageTitle, PrimaryLink, Toast } from '@/components/admin/ui';
import { deleteInsuranceRequirement, verifyInsuranceRequirement } from './actions';

export const dynamic = 'force-dynamic';

export default async function InsuranceRequirementsPage({
  params,
  searchParams,
}: PageProps<'/[locale]/admin/insurance'>) {
  const locale = (await params).locale as Locale;
  const sp = await searchParams;
  const m = getMessages(locale);
  const t = m.admin;
  const ti = t.insurance;
  const rows = await insuranceRepo.listRequirements(getPrisma());

  return (
    <>
      <PageTitle
        title={ti.title}
        action={
          <PrimaryLink href={`/${locale}/admin/insurance/new`}>
            <Plus className="size-4" aria-hidden /> {ti.new}
          </PrimaryLink>
        }
      />
      <Toast kind={typeof sp.toast === 'string' ? sp.toast : undefined} t={t.toast} />
      <p className="mb-4 max-w-3xl text-sm text-ink-500">{ti.intro}</p>

      {rows.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-ink-200 bg-surface p-10 text-center text-ink-500">
          {ti.empty}
        </p>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {rows.map((r) => {
            const draft = r.verifiedBy === INSURANCE_REQUIREMENT_DRAFT;
            const stale = needsReview(r.lastVerifiedAt);
            return (
              <li
                key={r.destinationCode}
                className={`rounded-2xl bg-surface p-5 shadow-soft ring-1 ${stale || draft ? 'ring-amber-200' : 'ring-ink-100'}`}
              >
                <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between sm:gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <span
                      aria-hidden
                      className="grid size-11 shrink-0 place-items-center rounded-xl bg-ink-50 text-2xl"
                    >
                      {flagEmoji(r.destinationCode)}
                    </span>
                    <div className="min-w-0">
                      <h2 className="font-semibold break-words">
                        {regionName(locale, r.destinationCode)}
                      </h2>
                      <p className="text-sm break-words text-ink-500">
                        {r.required
                          ? format(ti.minLine, {
                              amount: formatMoney(locale, r.minMedicalCover * 100, r.coverCurrency),
                            })
                          : ti.notRequired}
                        {' · '}
                        {r.appliesTo.map((v) => m.visaType[v]).join(', ')}
                      </p>
                    </div>
                  </div>
                  {/* Phones: pills under the title; wider screens: on the right. */}
                  <div className="flex flex-wrap gap-1 sm:shrink-0 sm:flex-col sm:items-end">
                    {draft && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-800 ring-1 ring-amber-200">
                        <FileWarning className="size-3" aria-hidden />
                        {ti.draft}
                      </span>
                    )}
                    <FreshnessPill stale={stale} t={t.status} />
                  </div>
                </div>
                <p className="mt-3 text-xs text-ink-500">
                  {t.table.verified}: {formatDate(locale, r.lastVerifiedAt)} · {r.verifiedBy}
                </p>
                <div className="mt-3 flex flex-wrap items-center gap-1 border-t border-ink-100 pt-3">
                  <form action={verifyInsuranceRequirement}>
                    <input type="hidden" name="code" value={r.destinationCode} />
                    <input type="hidden" name="locale" value={locale} />
                    <button
                      title={t.table.markVerifiedHint}
                      className="flex min-h-11 items-center gap-1 rounded-lg px-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-50"
                    >
                      <CheckCheck className="size-4" aria-hidden /> {t.table.markVerified}
                    </button>
                  </form>
                  <Link
                    href={`/${locale}/admin/insurance/${r.destinationCode}`}
                    className="flex min-h-11 items-center gap-1 rounded-lg px-2 text-xs font-semibold text-ink-700 hover:bg-ink-50"
                  >
                    <Pencil className="size-4" aria-hidden /> {t.table.edit}
                  </Link>
                  <a
                    href={r.sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex min-h-11 items-center gap-1 rounded-lg px-2 text-xs font-semibold text-ink-500 hover:bg-ink-50"
                  >
                    <ExternalLink className="size-4" aria-hidden /> {t.table.source}
                  </a>
                  <form action={deleteInsuranceRequirement} className="ml-auto">
                    <input type="hidden" name="code" value={r.destinationCode} />
                    <input type="hidden" name="locale" value={locale} />
                    <ConfirmButton
                      message={ti.deleteConfirm}
                      className="flex min-h-11 items-center gap-1 rounded-lg px-2 text-xs font-semibold text-rose-600 hover:bg-rose-50"
                    >
                      <Trash2 className="size-4" aria-hidden /> {t.table.delete}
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
