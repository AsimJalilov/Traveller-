import Link from 'next/link';
import { CheckCheck, ExternalLink, Mail, Pencil, Plus, Trash2 } from 'lucide-react';
import { needsReview } from '@travelapp/core';
import { airlineRepo, claimRepo, getPrisma } from '@travelapp/db';
import { format, formatDate, getMessages, type Locale } from '@travelapp/i18n';
import { ConfirmButton } from '@/components/admin/confirm-button';
import { FreshnessPill, PageTitle, PrimaryLink, Toast } from '@/components/admin/ui';
import { deleteAirlineContact, verifyAirlineContact } from '../claims/actions';

export const dynamic = 'force-dynamic';

export default async function AirlinesPage({
  params,
  searchParams,
}: PageProps<'/[locale]/admin/airlines'>) {
  const locale = (await params).locale as Locale;
  const sp = await searchParams;
  const t = getMessages(locale).admin;
  const ta = t.claims.airlines;
  const db = getPrisma();
  const [contacts, counts] = await Promise.all([
    airlineRepo.listAirlineContacts(db),
    claimRepo.adminClaimCounts(db),
  ]);
  const waiting = counts.needs_contact ?? 0;

  return (
    <>
      <PageTitle
        title={ta.title}
        action={
          <PrimaryLink href={`/${locale}/admin/airlines/new`}>
            <Plus className="size-4" aria-hidden /> {ta.new}
          </PrimaryLink>
        }
      />
      <Toast kind={typeof sp.toast === 'string' ? sp.toast : undefined} t={t.toast} />
      <p className="mb-4 max-w-3xl text-sm text-ink-500">{ta.intro}</p>
      {waiting > 0 && (
        <Link
          href={`/${locale}/admin/claims?status=needs_contact`}
          className="mb-4 inline-flex rounded-xl bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-800 ring-1 ring-amber-200 hover:bg-amber-100"
        >
          {format(ta.waiting, { count: waiting })}
        </Link>
      )}

      {contacts.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-ink-200 bg-surface p-10 text-center text-ink-500">
          {ta.empty}
        </p>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {contacts.map((c) => {
            const stale = needsReview(c.lastVerifiedAt);
            return (
              <li
                key={c.carrier}
                className={`rounded-2xl bg-surface p-5 shadow-soft ring-1 ${stale ? 'ring-amber-200' : 'ring-ink-100'}`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-ink-50 font-mono text-sm font-bold">
                      {c.carrier}
                    </span>
                    <div className="min-w-0">
                      <h2 className="truncate font-semibold">{c.name}</h2>
                      <p className="flex items-center gap-1 truncate text-sm text-ink-500">
                        <Mail className="size-3.5 shrink-0" aria-hidden />
                        <span className="truncate">{c.claimsEmail ?? c.claimsUrl}</span>
                      </p>
                    </div>
                  </div>
                  <FreshnessPill stale={stale} t={t.status} />
                </div>
                <p className="mt-3 text-xs text-ink-500">
                  {t.table.verified}: {formatDate(locale, c.lastVerifiedAt)} · {c.verifiedBy}
                </p>
                <div className="mt-3 flex flex-wrap items-center gap-1 border-t border-ink-100 pt-3">
                  <form action={verifyAirlineContact}>
                    <input type="hidden" name="carrier" value={c.carrier} />
                    <input type="hidden" name="locale" value={locale} />
                    <button
                      title={t.table.markVerifiedHint}
                      className="flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-50"
                    >
                      <CheckCheck className="size-4" aria-hidden /> {t.table.markVerified}
                    </button>
                  </form>
                  <Link
                    href={`/${locale}/admin/airlines/${c.carrier}`}
                    className="flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-semibold text-ink-700 hover:bg-ink-50"
                  >
                    <Pencil className="size-4" aria-hidden /> {t.table.edit}
                  </Link>
                  <a
                    href={c.sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-semibold text-ink-500 hover:bg-ink-50"
                  >
                    <ExternalLink className="size-4" aria-hidden /> {t.table.source}
                  </a>
                  <form action={deleteAirlineContact} className="ml-auto">
                    <input type="hidden" name="carrier" value={c.carrier} />
                    <input type="hidden" name="locale" value={locale} />
                    <ConfirmButton
                      message={ta.deleteConfirm}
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
