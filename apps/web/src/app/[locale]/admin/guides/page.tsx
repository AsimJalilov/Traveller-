import Link from 'next/link';
import { CheckCheck, ExternalLink, Pencil, Plus, Trash2 } from 'lucide-react';
import { flagEmoji, needsReview } from '@travelapp/core';
import { adminRepo, getPrisma } from '@travelapp/db';
import {
  formatDate,
  formatMoney,
  getMessages,
  plural,
  regionName,
  type Locale,
} from '@travelapp/i18n';
import { ConfirmButton } from '@/components/admin/confirm-button';
import { FreshnessPill, PageTitle, PrimaryLink, Toast } from '@/components/admin/ui';
import { deleteCountryGuide, markCountryGuideVerified } from '../actions';

export const dynamic = 'force-dynamic';

export default async function GuidesPage({
  params,
  searchParams,
}: PageProps<'/[locale]/admin/guides'>) {
  const locale = (await params).locale as Locale;
  const sp = await searchParams;
  const t = getMessages(locale).admin;
  const guides = await adminRepo.listCountryGuides(getPrisma());

  return (
    <>
      <PageTitle
        title={t.nav.guides}
        action={
          <PrimaryLink href={`/${locale}/admin/guides/new`}>
            <Plus className="size-4" aria-hidden /> {t.form.newGuide}
          </PrimaryLink>
        }
      />
      <Toast kind={typeof sp.toast === 'string' ? sp.toast : undefined} t={t.toast} />
      <p className="mb-2 text-sm text-ink-500">{plural(locale, t.table.total, guides.length)}</p>

      {guides.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-ink-200 bg-surface p-10 text-center text-ink-500">
          {t.table.empty}
        </p>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {guides.map((g) => {
            const stale = needsReview(g.lastVerifiedAt);
            return (
              <li
                key={g.id}
                className={`rounded-2xl bg-surface p-5 shadow-soft ring-1 ${stale ? 'ring-amber-200' : 'ring-ink-100'}`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span
                      className="grid size-11 place-items-center rounded-xl bg-ink-50 text-2xl"
                      aria-hidden
                    >
                      {flagEmoji(g.countryCode)}
                    </span>
                    <div>
                      <h2 className="font-semibold">{regionName(locale, g.countryCode)}</h2>
                      <p className="text-sm text-ink-500">
                        {t.table.budget}: {formatMoney(locale, g.avgDailyBudget * 100, 'USD')} ·{' '}
                        {g.currency} · {g.plugType}
                      </p>
                    </div>
                  </div>
                  <FreshnessPill stale={stale} t={t.status} />
                </div>
                <p className="mt-3 text-xs text-ink-500">
                  {t.table.verified}: {formatDate(locale, g.lastVerifiedAt)} · {g.verifiedBy}
                </p>
                <div className="mt-3 flex items-center gap-1 border-t border-ink-100 pt-3">
                  <form action={markCountryGuideVerified}>
                    <input type="hidden" name="countryCode" value={g.countryCode} />
                    <input type="hidden" name="locale" value={locale} />
                    <button
                      title={t.table.markVerifiedHint}
                      className="flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-50"
                    >
                      <CheckCheck className="size-4" aria-hidden /> {t.table.markVerified}
                    </button>
                  </form>
                  <Link
                    href={`/${locale}/admin/guides/${g.countryCode}`}
                    className="flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-semibold text-ink-700 hover:bg-ink-50"
                  >
                    <Pencil className="size-4" aria-hidden /> {t.table.edit}
                  </Link>
                  <a
                    href={g.sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-semibold text-ink-500 hover:bg-ink-50"
                  >
                    <ExternalLink className="size-4" aria-hidden /> {t.table.source}
                  </a>
                  <form action={deleteCountryGuide} className="ml-auto">
                    <input type="hidden" name="countryCode" value={g.countryCode} />
                    <input type="hidden" name="locale" value={locale} />
                    <ConfirmButton
                      message={t.table.confirmDelete}
                      className="flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-50"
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
