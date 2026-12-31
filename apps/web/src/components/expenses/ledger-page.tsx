import 'server-only';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, CalendarDays, Wallet } from 'lucide-react';
import { InsetList, InsetRow } from '@/components/ui/inset-list';
import { EXPENSE_CURRENCIES } from '@travelapp/core';
import { expenseRepo, getPrisma } from '@travelapp/db';
import { format, getMessages, type Locale } from '@travelapp/i18n';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { joinPlanLedgerAction, startLedgerAction } from '@/app/[locale]/expenses/actions';
import type { AppUser } from '@/lib/auth/session';
import {
  expenseErrorText,
  inviteList,
  ledgerTitle,
  ledgerView,
  previewRates,
} from '@/lib/expenses';
import { Ledger } from './ledger';
import { btn, input } from './expense-ui';

const card = 'rounded-group bg-surface p-6 ring-1 ring-separator sm:p-8';

/**
 * `/trips/:id/expenses` and `/buddy/plans/:id/expenses`. Members see the ledger; the trip or
 * plan owner without a ledger sees "start"; an accepted plan member sees "join"; everyone else 404.
 */
export async function LedgerPage({
  locale,
  user,
  subject,
  searchParams,
}: {
  locale: Locale;
  user: AppUser;
  subject: { kind: 'trip' | 'plan'; id: string };
  searchParams: Record<string, string | string[] | undefined>;
}) {
  const db = getPrisma();
  const all = getMessages(locale);
  const t = all.expenses;
  const ref = subject.kind === 'trip' ? { tripId: subject.id } : { planId: subject.id };
  const ctx = await expenseRepo.getLedgerFor(db, ref, user.id);
  const back =
    subject.kind === 'trip'
      ? { href: `/${locale}/trips/${subject.id}`, label: t.backTrip }
      : { href: `/${locale}/buddy/plans/${subject.id}`, label: t.backPlan };
  const error = typeof searchParams.error === 'string' ? searchParams.error : null;
  const toastKey = typeof searchParams.toast === 'string' ? searchParams.toast : null;

  let body: React.ReactNode;
  let title = t.title;
  let dates: string | null = null;
  if (ctx) {
    const view = ledgerView(ctx, locale, await expenseRepo.ledgerUsage(db, ctx));
    title = view.subject.title;
    dates = view.subject.dates;
    const rates = view.writable ? await previewRates(view.currency, view.today) : [];
    const invites = await inviteList(ctx, user.id, locale);
    body = (
      <Ledger
        locale={locale}
        t={t}
        view={view}
        rates={rates.map((r) => ({ currency: r.currency, rateMicros: r.rateMicros }))}
        invites={invites}
        premiumHref={`/${locale}/premium`}
        initialToast={toastKey ? ((t.toast as Record<string, string>)[toastKey] ?? null) : null}
      />
    );
  } else {
    // No access to a ledger: start (owner), join (accepted plan member) or 404.
    const owner =
      subject.kind === 'trip'
        ? await db.trip.findFirst({
            where: { id: subject.id, userId: user.id },
            select: { destinationCode: true },
          })
        : await db.tripPlan.findFirst({
            where: { id: subject.id, ownerId: user.id },
            select: { destinationCode: true },
          });
    const hasLedger = !!(await expenseRepo.ledgerIdFor(db, ref));
    if (owner && !hasLedger) {
      title = ledgerTitle(locale, {
        kind: subject.kind,
        id: subject.id,
        destinationCode: owner.destinationCode,
        city: null,
        startDate: '',
        endDate: '',
      });
      body = (
        <section className={card} aria-labelledby="start">
          <h2 id="start" className="flex items-center gap-2 text-lg font-bold">
            <Wallet aria-hidden className="size-5 text-brand-600" /> {t.start.title}
          </h2>
          <p className="mt-2 text-ink-700">{t.card.startHint}</p>
          <form action={startLedgerAction} className="mt-5 space-y-4">
            <input type="hidden" name="locale" value={locale} />
            <input
              type="hidden"
              name={subject.kind === 'trip' ? 'tripId' : 'planId'}
              value={subject.id}
            />
            <label className="block text-sm font-semibold text-ink-700">
              {t.join.yourName}
              <input
                name="displayName"
                required
                maxLength={40}
                autoComplete="nickname"
                defaultValue={user.displayName?.trim() ?? ''}
                aria-describedby="start-name-hint"
                className={input}
              />
            </label>
            <p id="start-name-hint" className="-mt-2 text-sm text-ink-500">
              {t.start.nameHint}
            </p>
            {error && (
              <p role="alert" className="text-sm font-medium text-rose-700">
                {expenseErrorText(locale, error)}
              </p>
            )}
            <label className="block text-sm font-semibold text-ink-700">
              {t.start.currency}
              <select name="currency" defaultValue="AZN" className={input}>
                {EXPENSE_CURRENCIES.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
            <p className="text-sm text-ink-500">{t.start.currencyHint}</p>
            <button type="submit" className={btn.primary}>
              {t.start.submit}
            </button>
          </form>
          <p className="mt-5 text-sm text-ink-500">{t.noMoney}</p>
        </section>
      );
    } else if (subject.kind === 'plan' && hasLedger) {
      const req = await db.joinRequest.findUnique({
        where: { planId_requesterId: { planId: subject.id, requesterId: user.id } },
        select: { status: true },
      });
      if (req?.status !== 'accepted') notFound();
      const me = await db.user.findUnique({
        where: { id: user.id },
        select: { displayName: true },
      });
      const name = me?.displayName?.trim() || null;
      body = (
        <section className={card} aria-labelledby="join">
          <h2 id="join" className="text-lg font-bold">
            {t.join.buddyTitle}
          </h2>
          <p className="mt-2 text-ink-700">{t.join.buddyText}</p>
          <p className="mt-2 text-sm text-ink-500">
            {name ? format(t.join.privacy, { name }) : t.join.privacyNoName}
          </p>
          {error && (
            <p role="alert" className="mt-3 text-sm font-medium text-rose-700">
              {error === 'participant_limit' ? t.inviteFull : expenseErrorText(locale, error)}
            </p>
          )}
          <form action={joinPlanLedgerAction} className="mt-5 space-y-4">
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="planId" value={subject.id} />
            {!name && (
              <label className="block text-sm font-semibold text-ink-700">
                {t.join.yourName}
                <input name="displayName" required maxLength={40} className={input} />
              </label>
            )}
            <div className="flex gap-2">
              <button type="submit" className={btn.primary}>
                {t.joinButton}
              </button>
              <Link href={back.href} className={btn.secondary}>
                {t.decline}
              </Link>
            </div>
          </form>
        </section>
      );
    } else notFound();
  }

  return (
    <>
      <SiteHeader locale={locale} t={all} user={user} />
      <main id="main" className="mx-auto max-w-3xl px-4 py-8 pb-28 sm:px-6 sm:py-12">
        <Link
          href={back.href}
          className="-ml-3 inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-sm font-medium text-ink-500 hover:bg-surface hover:text-ink-900"
        >
          <ArrowLeft className="size-4" aria-hidden /> {back.label}
        </Link>
        <header className="mt-4 mb-6">
          <p className="text-sm font-semibold text-brand-700">{t.title}</p>
          <h1 className="text-large-title text-label lg:text-[2.5rem] lg:leading-[3rem] text-balance">
            {title}
          </h1>
          {dates && <p className="mt-1 text-ink-500">{dates}</p>}
        </header>
        {error && ctx && (
          <p role="alert" className="mb-4 text-sm font-medium text-rose-700">
            {expenseErrorText(locale, error)}
          </p>
        )}
        {ctx && subject.kind === 'trip' ? (
          <InsetList className="mb-6">
            <InsetRow
              href={`/${locale}/trips/${subject.id}/plan`}
              icon={<CalendarDays className="size-[1.125rem]" />}
              title={all.dayPlan.row}
              subtitle={all.dayPlan.shared}
            />
          </InsetList>
        ) : null}
        {body}
      </main>
      <SiteFooter locale={locale} t={all} />
    </>
  );
}
