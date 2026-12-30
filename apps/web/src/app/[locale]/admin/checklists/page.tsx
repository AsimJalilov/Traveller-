import Link from 'next/link';
import {
  ArrowRight,
  CalendarClock,
  CheckCheck,
  ExternalLink,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import { flagEmoji, needsReview } from '@travelapp/core';
import { checklistRepo, getPrisma } from '@travelapp/db';
import { formatDate, getMessages, plural, regionName, type Locale } from '@travelapp/i18n';
import { ConfirmButton } from '@/components/admin/confirm-button';
import { FreshnessPill, PageTitle, PrimaryLink, Toast } from '@/components/admin/ui';
import { deleteChecklist, markChecklistVerified } from '../actions';

export const dynamic = 'force-dynamic';

export default async function ChecklistsPage({
  params,
  searchParams,
}: PageProps<'/[locale]/admin/checklists'>) {
  const locale = (await params).locale as Locale;
  const sp = await searchParams;
  const t = getMessages(locale).admin;
  const lists = await checklistRepo.adminListChecklists(getPrisma());
  const action =
    'flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-semibold hover:bg-ink-50';

  return (
    <>
      <PageTitle
        title={t.nav.checklists}
        action={
          <PrimaryLink href={`/${locale}/admin/checklists/new`}>
            <Plus className="size-4" aria-hidden /> {t.form.newChecklist}
          </PrimaryLink>
        }
      />
      <Toast kind={typeof sp.toast === 'string' ? sp.toast : undefined} t={t.toast} />
      <p className="mb-2 text-sm text-ink-500">{plural(locale, t.table.total, lists.length)}</p>

      {lists.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-ink-200 bg-surface p-10 text-center text-ink-500">
          {t.table.empty}
        </p>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {lists.map((c) => {
            const stale = needsReview(c.lastVerifiedAt);
            return (
              <li
                key={c.id}
                className={`rounded-2xl bg-surface p-5 shadow-soft ring-1 ${stale ? 'ring-amber-200' : 'ring-ink-100'}`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span
                      className="grid size-11 place-items-center rounded-xl bg-ink-50 text-2xl"
                      aria-hidden
                    >
                      {c.destinationCode ? flagEmoji(c.destinationCode) : '🇪🇺'}
                    </span>
                    <div>
                      <h2 className="flex items-center gap-1.5 font-semibold">
                        {flagEmoji(c.passportCountryCode)}
                        <ArrowRight className="size-3.5 text-ink-500" aria-hidden />
                        {c.destinationCode
                          ? regionName(locale, c.destinationCode)
                          : t.form.sharedChecklist}
                      </h2>
                      <p className="text-sm text-ink-500">
                        {plural(locale, t.table.itemCount, c._count.items)}
                        {c.appointmentProvider && (
                          <>
                            {' · '}
                            <CalendarClock className="inline size-3.5" aria-hidden />{' '}
                            {c.appointmentProvider}
                          </>
                        )}
                      </p>
                    </div>
                  </div>
                  <FreshnessPill stale={stale} t={t.status} />
                </div>
                <p className="mt-3 text-xs text-ink-500">
                  {t.table.verified}: {formatDate(locale, c.lastVerifiedAt)} · {c.verifiedBy}
                </p>
                <div className="mt-3 flex flex-wrap items-center gap-1 border-t border-ink-100 pt-3">
                  <form action={markChecklistVerified}>
                    <input type="hidden" name="id" value={c.id} />
                    <input type="hidden" name="locale" value={locale} />
                    <button
                      title={t.table.markVerifiedHint}
                      className={`${action} text-emerald-700 hover:bg-emerald-50`}
                    >
                      <CheckCheck className="size-4" aria-hidden /> {t.table.markVerified}
                    </button>
                  </form>
                  <Link
                    href={`/${locale}/admin/checklists/${c.id}`}
                    className={`${action} text-ink-700`}
                  >
                    <Pencil className="size-4" aria-hidden /> {t.table.edit}
                  </Link>
                  <a
                    href={c.sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`${action} text-ink-500`}
                  >
                    <ExternalLink className="size-4" aria-hidden /> {t.table.source}
                  </a>
                  {c.passportCountryCode === 'AZ' && c.destination && (
                    <Link
                      href={`/${locale}/visa/${c.destination.slug}`}
                      className={`${action} text-brand-600`}
                    >
                      {t.table.view}
                    </Link>
                  )}
                  <form action={deleteChecklist} className="ml-auto">
                    <input type="hidden" name="id" value={c.id} />
                    <input type="hidden" name="locale" value={locale} />
                    <ConfirmButton
                      message={t.table.confirmDelete}
                      className={`${action} text-rose-600 hover:bg-rose-50`}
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
