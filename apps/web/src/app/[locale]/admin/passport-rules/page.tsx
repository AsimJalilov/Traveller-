import Link from 'next/link';
import { CheckCheck, ExternalLink, FileWarning, Pencil, Plus, Trash2 } from 'lucide-react';
import { PASSPORT_RULE_DRAFT, flagEmoji, needsReview } from '@travelapp/core';
import { getPrisma, passportRepo } from '@travelapp/db';
import { format, formatDate, getMessages, regionName, type Locale } from '@travelapp/i18n';
import { ConfirmButton } from '@/components/admin/confirm-button';
import { FreshnessPill, PageTitle, PrimaryLink, Toast } from '@/components/admin/ui';
import { deletePassportRule, verifyPassportRule } from './actions';

export const dynamic = 'force-dynamic';

/** Admin: passport validity rules — drafts first, then stale-first. Verification data is admin-only. */
export default async function PassportRulesPage({
  params,
  searchParams,
}: PageProps<'/[locale]/admin/passport-rules'>) {
  const locale = (await params).locale as Locale;
  const sp = await searchParams;
  const t = getMessages(locale).admin;
  const tp = t.passportRules;
  const rows = await passportRepo.listRules(getPrisma());

  return (
    <>
      <PageTitle
        title={tp.title}
        action={
          <PrimaryLink href={`/${locale}/admin/passport-rules/new`}>
            <Plus className="size-4" aria-hidden /> {tp.new}
          </PrimaryLink>
        }
      />
      <Toast kind={typeof sp.toast === 'string' ? sp.toast : undefined} t={t.toast} />
      <p className="mb-4 max-w-3xl text-sm text-ink-500">{tp.intro}</p>

      {rows.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-ink-200 bg-surface p-10 text-center text-ink-500">
          {tp.empty}
        </p>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {rows.map((r) => {
            const draft = r.verifiedBy === PASSPORT_RULE_DRAFT;
            const stale = needsReview(r.lastVerifiedAt);
            return (
              <li
                key={r.id}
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
                        <span className="ml-1 text-xs font-normal text-ink-500">
                          {`${r.passportCountryCode} → ${r.destinationCode}`}
                        </span>
                      </h2>
                      <p className="text-sm break-words text-ink-500">
                        {format(tp.line, { basis: tp.basis[r.basis], m: r.extraMonths })}
                        {r.blankPages !== null &&
                          ` · ${r.blankPages} ${tp.form.blankPages.toLowerCase()}`}
                        {r.idCardAccepted && ` · ${tp.idCard}`}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1 sm:shrink-0 sm:flex-col sm:items-end">
                    {draft && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-800 ring-1 ring-amber-200">
                        <FileWarning className="size-3" aria-hidden />
                        {tp.draft}
                      </span>
                    )}
                    <FreshnessPill stale={stale} t={t.status} />
                  </div>
                </div>
                {r.reviewNote && (
                  <p className="mt-3 rounded-lg bg-ink-50 px-3 py-2 text-xs text-ink-700">
                    {r.reviewNote}
                  </p>
                )}
                <p className="mt-3 text-xs text-ink-500">
                  {t.table.verified}: {formatDate(locale, r.lastVerifiedAt)} · {r.verifiedBy}
                </p>
                <div className="mt-3 flex flex-wrap items-center gap-1 border-t border-ink-100 pt-3">
                  <form action={verifyPassportRule}>
                    <input type="hidden" name="id" value={r.id} />
                    <input type="hidden" name="locale" value={locale} />
                    <button
                      title={t.table.markVerifiedHint}
                      className="flex min-h-11 items-center gap-1 rounded-lg px-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-50"
                    >
                      <CheckCheck className="size-4" aria-hidden /> {tp.verify}
                    </button>
                  </form>
                  <Link
                    href={`/${locale}/admin/passport-rules/${r.id}`}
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
                  <form action={deletePassportRule} className="ml-auto">
                    <input type="hidden" name="id" value={r.id} />
                    <input type="hidden" name="locale" value={locale} />
                    <ConfirmButton
                      message={tp.deleteConfirm}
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
