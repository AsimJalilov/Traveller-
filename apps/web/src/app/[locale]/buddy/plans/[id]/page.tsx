import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import {
  ArrowLeft,
  BadgeCheck,
  CalendarDays,
  Check,
  EyeOff,
  Flag,
  Mail,
  MessageCircle,
  Phone,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { flagEmoji } from '@travelapp/core';
import { canRate, canRequestJoin, canSeeContacts, isBuddyVerified } from '@travelapp/core/buddy';
import {
  buddyRepo,
  chatRepo,
  expenseRepo,
  getPrisma,
  moderationRepo,
  planRepo,
} from '@travelapp/db';
import { ExpensesCard } from '@/components/expenses/expenses-card';
import { ledgerCard } from '@/lib/expenses';
import {
  format,
  formatDate,
  formatMoney,
  formatNumber,
  getMessages,
  isLocale,
  plural,
  regionName,
  type Locale,
  type Messages,
} from '@travelapp/i18n';
import { ConfirmButton } from '@/components/admin/confirm-button';
import { Toast } from '@/components/admin/ui';
import { JoinForm } from '@/components/buddy/join-form';
import { RatingBadge, RatingForm } from '@/components/buddy/rating-form';
import { SafetyNote, tripDates } from '@/components/buddy/plan-ui';
import { ReadinessBanner } from '@/components/buddy/readiness';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { requireUser } from '@/lib/auth/session';
import { pageMetadata } from '@/lib/seo';
import { cancelRequestAction, closePlanAction, decideRequestAction } from '../../plan-actions';

export const dynamic = 'force-dynamic';

type B = Messages['buddy'];
type JoinCode = keyof B['errors']['join'];

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/buddy/plans/[id]'>): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getMessages(locale).buddy;
  // The plan itself stays out of metadata: plans are for signed-in members only.
  return pageMetadata(locale, { title: t.plans.title, path: '/buddy', index: false });
}

const statusTone: Record<string, string> = {
  pending: 'bg-amber-50 text-amber-800 ring-amber-200',
  accepted: 'bg-emerald-50 text-emerald-800 ring-emerald-200',
  declined: 'bg-ink-50 text-ink-700 ring-ink-200',
  cancelled: 'bg-ink-50 text-ink-700 ring-ink-200',
  open: 'bg-emerald-50 text-emerald-800 ring-emerald-200',
  full: 'bg-brand-50 text-brand-800 ring-brand-100',
  closed: 'bg-ink-50 text-ink-700 ring-ink-200',
};

function Pill({ tone, children }: { tone: string; children: React.ReactNode }) {
  return (
    <span
      className={`inline-block rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ${statusTone[tone] ?? statusTone.closed}`}
    >
      {children}
    </span>
  );
}

function Avatar({ name }: { name: string | null }) {
  return (
    <span className="grid size-10 shrink-0 place-items-center rounded-full bg-brand-50 font-bold text-brand-700">
      {(name ?? '?').slice(0, 1).toUpperCase()}
    </span>
  );
}

function ContactCard({
  t,
  contact,
  chatHref,
}: {
  t: B;
  contact: { email: string | null; phone: string | null };
  chatHref: string;
}) {
  return (
    <div className="mt-3 rounded-xl bg-emerald-50 p-4 text-sm ring-1 ring-emerald-200">
      <p className="font-semibold text-emerald-900">{t.detail.contacts}</p>
      <dl className="mt-2 space-y-1.5">
        {contact.phone && (
          <div className="flex items-center gap-2">
            <Phone className="size-4 text-emerald-700" aria-hidden />
            <dt className="sr-only">{t.detail.phone}</dt>
            <dd>
              <a className="font-medium underline" href={`tel:${contact.phone}`}>
                {contact.phone}
              </a>
            </dd>
          </div>
        )}
        {contact.email && (
          <div className="flex items-center gap-2">
            <Mail className="size-4 text-emerald-700" aria-hidden />
            <dt className="sr-only">{t.detail.email}</dt>
            <dd className="min-w-0 break-all">
              <a className="font-medium underline" href={`mailto:${contact.email}`}>
                {contact.email}
              </a>
            </dd>
          </div>
        )}
      </dl>
      <p className="mt-2 text-xs text-emerald-800">{t.detail.contactsHint}</p>
      <Link
        href={chatHref}
        className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 py-2 text-sm font-semibold text-on-fill hover:bg-emerald-800"
      >
        <MessageCircle className="size-4" aria-hidden /> {t.chat.open}
      </Link>
    </div>
  );
}

function ReportLink({
  locale,
  planId,
  userId,
  label,
}: {
  locale: string;
  planId: string;
  userId: string;
  label: string;
}) {
  return (
    <Link
      href={`/${locale}/buddy/report?plan=${planId}&user=${userId}`}
      className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-ink-500 hover:text-rose-700"
    >
      <Flag className="size-3.5" aria-hidden /> {label}
    </Link>
  );
}

export default async function PlanPage({
  params,
  searchParams,
}: PageProps<'/[locale]/buddy/plans/[id]'>) {
  const { locale: l, id } = await params;
  if (!isLocale(l)) notFound();
  const locale = l as Locale;
  const sp = await searchParams;
  const user = await requireUser(locale, `/buddy/plans/${id}`);
  const t = getMessages(locale);
  const b = t.buddy;
  const db = getPrisma();
  const plan = await planRepo.getPlan(db, id);
  if (!plan) notFound();

  const isOwner = plan.ownerId === user.id;
  const mine = plan.requests.find((r) => r.requesterId === user.id) ?? null;
  // Closed, cancelled or hidden plans are only visible to the people involved; blocked
  // members and plans of suspended members don't exist for anyone else.
  const listed =
    (plan.status === 'open' || plan.status === 'full') &&
    !plan.hiddenAt &&
    !plan.owner.buddySuspension;
  if (!isOwner && !mine && !listed) notFound();
  if (!isOwner && (await moderationRepo.isBlockedEitherWay(db, user.id, plan.ownerId))) notFound();

  const expenseLedger = await expenseRepo.getLedgerFor(db, { planId: plan.id }, user.id);
  const expenseLedgerExists =
    !!expenseLedger || !!(await expenseRepo.ledgerIdFor(db, { planId: plan.id }));
  const facts = await buddyRepo.trustFacts(db, user.id);
  const verified = isBuddyVerified(facts);
  const hasName = !!user.displayName?.trim();
  const accepted = plan.requests.filter((r) => r.status === 'accepted').length;
  const left = Math.max(0, plan.spots - accepted);
  const now = new Date();
  const joinVerdict = plan.hiddenAt
    ? ('closed' as const)
    : canRequestJoin(plan, user.id, mine?.status ?? null, now);
  const place = plan.city
    ? `${plan.city}, ${regionName(locale, plan.destinationCode)}`
    : regionName(locale, plan.destinationCode);
  const errorCode = typeof sp.error === 'string' && sp.error in b.errors.join ? sp.error : null;

  // Contacts: the owner sees each accepted member's; an accepted member sees the owner's.
  const ownerContact =
    mine && canSeeContacts(user.id, plan, mine)
      ? await planRepo.contactCard(db, plan.ownerId)
      : null;
  const memberContacts = isOwner
    ? new Map(
        await Promise.all(
          plan.requests
            .filter((r) => canSeeContacts(user.id, plan, r))
            .map(async (r) => [r.id, await planRepo.contactCard(db, r.requesterId)] as const),
        ),
      )
    : new Map();
  // Ratings: badges next to names, and who the viewer can rate now that the trip is over.
  const summaries = await chatRepo.ratingSummaries(db, [
    plan.ownerId,
    ...plan.requests.map((r) => r.requesterId),
  ]);
  const badge = (userId: string) => {
    const s = summaries.get(userId);
    return s
      ? plural(locale, b.rating.summary, s.count, {
          average: formatNumber(locale, s.average, { minimumFractionDigits: 1 }),
        })
      : null;
  };
  const rated = new Set(
    (await chatRepo.ratingsGivenOnPlan(db, plan.id, user.id)).map((r) => r.rateeId),
  );
  const rateable = (
    isOwner
      ? plan.requests.map((r) => ({ id: r.requesterId, name: r.requester.displayName, req: r }))
      : mine
        ? [{ id: plan.ownerId, name: plan.owner.displayName, req: mine }]
        : []
  ).filter(
    (x) =>
      canRate(
        {
          raterId: user.id,
          rateeId: x.id,
          ownerId: plan.ownerId,
          requesterId: x.req.requesterId,
          status: x.req.status,
          endDate: plan.endDate,
        },
        now,
      ) === 'ok',
  );
  const starLabels = [1, 2, 3, 4, 5].map((n) => plural(locale, b.rating.star, n));
  // The owner reviews pending requests first.
  const order = { pending: 0, accepted: 1, declined: 2, cancelled: 3 } as const;
  const requests = [...plan.requests].sort((a, c) => order[a.status] - order[c.status]);

  return (
    <>
      <SiteHeader locale={locale} t={t} user={user} />
      <main id="main" className="mx-auto max-w-3xl px-4 py-8 sm:px-6 sm:py-12">
        <Link
          href={`/${locale}/buddy`}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-700 hover:text-ink-900"
        >
          <ArrowLeft className="size-4" aria-hidden /> {b.detail.back}
        </Link>

        <div className="mt-4">
          <Toast kind={typeof sp.toast === 'string' ? sp.toast : undefined} t={b.toastPlans} />
          {errorCode && (
            <p
              role="alert"
              className="mb-5 rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-800 ring-1 ring-rose-200"
            >
              {b.errors.join[errorCode as JoinCode]}
            </p>
          )}
        </div>

        {plan.hiddenAt && (
          <p
            role="status"
            className="mb-5 flex items-start gap-2 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900 ring-1 ring-amber-200"
          >
            <EyeOff className="mt-0.5 size-4 shrink-0" aria-hidden /> {b.detail.hidden}
          </p>
        )}
        <article className="rounded-2xl bg-surface p-5 shadow-soft ring-1 ring-ink-100 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <h1 className="flex items-center gap-2 text-title-1 text-label">
              <span aria-hidden>{flagEmoji(plan.destinationCode)}</span>
              <span className="min-w-0 break-words">{place}</span>
            </h1>
            <Pill tone={plan.status}>{b.detail.status[plan.status]}</Pill>
          </div>
          <p className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-sm text-ink-700">
            <span className="inline-flex items-center gap-1.5">
              <CalendarDays className="size-4 text-ink-500" aria-hidden />
              {tripDates(locale, plan.startDate, plan.endDate)}
            </span>
            {left > 0 && (
              <span className="inline-flex items-center gap-1.5">
                <Users className="size-4 text-ink-500" aria-hidden />
                {plural(locale, b.plans.spotsLeft, left)}
              </span>
            )}
            {plan.budgetUsd !== null && (
              <span className="inline-flex items-center gap-1.5">
                <Wallet className="size-4 text-ink-500" aria-hidden />
                {format(b.plans.budget, {
                  amount: formatMoney(locale, plan.budgetUsd * 100, 'USD'),
                })}
              </span>
            )}
          </p>
          <p className="mt-4 whitespace-pre-line text-ink-900">{plan.description}</p>
          <div className="mt-5 flex items-center gap-3 border-t border-ink-100 pt-4">
            <Avatar name={plan.owner.displayName} />
            <div className="text-sm">
              <p className="text-xs text-ink-500">{b.detail.owner}</p>
              <p className="flex items-center gap-1.5 font-semibold">
                <Link href={`/${locale}/buddy/members/${plan.ownerId}`} className="hover:underline">
                  {plan.owner.displayName}
                </Link>
                <BadgeCheck className="size-4 text-emerald-600" aria-label={b.plans.verified} />
              </p>
              {badge(plan.ownerId) && <RatingBadge text={badge(plan.ownerId) ?? ''} />}
              <p className="text-xs text-ink-500">
                {format(b.plans.memberSince, {
                  date: formatDate(locale, plan.owner.createdAt, {
                    month: 'long',
                    year: 'numeric',
                  }),
                })}
              </p>
            </div>
          </div>
          {ownerContact && mine && (
            <ContactCard
              t={b}
              contact={ownerContact}
              chatHref={`/${locale}/buddy/chat/${mine.id}`}
            />
          )}
          {!isOwner && (
            <ReportLink
              locale={locale}
              planId={plan.id}
              userId={plan.ownerId}
              label={b.report.link}
            />
          )}
        </article>

        <div className="mt-5">
          <SafetyNote t={b} />
        </div>

        {/* Shared expenses: members see the ledger; an accepted member may join it */}
        {(expenseLedger || isOwner || (mine?.status === 'accepted' && expenseLedgerExists)) && (
          <ExpensesCard
            className="mt-8"
            t={t.expenses}
            href={`/${locale}/buddy/plans/${plan.id}/expenses`}
            card={ledgerCard(expenseLedger, locale)}
            mode={expenseLedger ? 'ledger' : isOwner ? 'start' : 'join'}
          />
        )}

        {rateable.length > 0 && (
          <section className="mt-8 space-y-3" aria-labelledby="rate-title">
            <h2 id="rate-title" className="text-lg font-semibold">
              {b.rating.title}
            </h2>
            {rateable.map((x) =>
              rated.has(x.id) ? (
                <p
                  key={x.id}
                  className="rounded-2xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800 ring-1 ring-emerald-200"
                >
                  {format(b.rating.done, { name: x.name ?? '' })}
                </p>
              ) : (
                <RatingForm
                  key={x.id}
                  locale={locale}
                  planId={plan.id}
                  rateeId={x.id}
                  name={x.name ?? ''}
                  t={b}
                  starLabels={starLabels}
                />
              ),
            )}
          </section>
        )}

        {isOwner ? (
          <section className="mt-8" aria-labelledby="requests-title">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 id="requests-title" className="text-lg font-semibold">
                {b.detail.requests}
              </h2>
              {(plan.status === 'open' || plan.status === 'full') && (
                <form action={closePlanAction}>
                  <input type="hidden" name="locale" value={locale} />
                  <input type="hidden" name="planId" value={plan.id} />
                  <ConfirmButton
                    message={b.detail.closeConfirm}
                    className="rounded-xl px-3 py-2 text-sm font-medium text-rose-700 ring-1 ring-rose-200 hover:bg-rose-50"
                  >
                    {b.detail.close}
                  </ConfirmButton>
                </form>
              )}
            </div>
            {requests.length === 0 ? (
              <p className="mt-4 rounded-2xl border border-dashed border-ink-200 p-6 text-center text-sm text-ink-500">
                {b.detail.noRequests}
              </p>
            ) : (
              <ul className="mt-4 space-y-3">
                {requests.map((r) => {
                  const contact = memberContacts.get(r.id);
                  return (
                    <li
                      key={r.id}
                      className="rounded-2xl bg-surface p-4 shadow-soft ring-1 ring-ink-100"
                    >
                      <div className="flex items-start gap-3">
                        <Avatar name={r.requester.displayName} />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="font-semibold">
                              <Link
                                href={`/${locale}/buddy/members/${r.requesterId}`}
                                className="hover:underline"
                              >
                                {r.requester.displayName}
                              </Link>
                              {badge(r.requesterId) && (
                                <span className="ml-2">
                                  <RatingBadge text={badge(r.requesterId) ?? ''} />
                                </span>
                              )}
                            </p>
                            <Pill tone={r.status}>{b.detail.requestStatus[r.status]}</Pill>
                          </div>
                          <p className="text-xs text-ink-500">
                            {format(b.plans.memberSince, {
                              date: formatDate(locale, r.requester.createdAt, {
                                month: 'long',
                                year: 'numeric',
                              }),
                            })}
                          </p>
                          <p className="mt-2 text-sm break-words whitespace-pre-line text-ink-700">
                            {r.message}
                          </p>
                          {contact && (
                            <ContactCard
                              t={b}
                              contact={contact}
                              chatHref={`/${locale}/buddy/chat/${r.id}`}
                            />
                          )}
                          <ReportLink
                            locale={locale}
                            planId={plan.id}
                            userId={r.requesterId}
                            label={b.report.link}
                          />
                          {r.status === 'pending' && (
                            <form action={decideRequestAction} className="mt-3 flex gap-2">
                              <input type="hidden" name="locale" value={locale} />
                              <input type="hidden" name="planId" value={plan.id} />
                              <input type="hidden" name="requestId" value={r.id} />
                              {plan.status === 'open' && (
                                <button
                                  name="decision"
                                  value="accept"
                                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-4 py-2 text-sm font-semibold text-on-fill hover:bg-emerald-800"
                                >
                                  <Check className="size-4" aria-hidden /> {b.detail.accept}
                                </button>
                              )}
                              <button
                                name="decision"
                                value="decline"
                                className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-semibold text-ink-700 ring-1 ring-ink-200 hover:bg-ink-50"
                              >
                                <X className="size-4" aria-hidden /> {b.detail.decline}
                              </button>
                            </form>
                          )}
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        ) : mine ? (
          <section className="mt-8 rounded-2xl bg-surface p-5 shadow-soft ring-1 ring-ink-100">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-semibold">{b.detail.yourRequest}</h2>
              <Pill tone={mine.status}>{b.detail.requestStatus[mine.status]}</Pill>
            </div>
            <p className="mt-2 text-sm break-words whitespace-pre-line text-ink-700">
              {mine.message}
            </p>
            {(mine.status === 'pending' || mine.status === 'accepted') && (
              <form action={cancelRequestAction} className="mt-4">
                <input type="hidden" name="locale" value={locale} />
                <input type="hidden" name="planId" value={plan.id} />
                <input type="hidden" name="requestId" value={mine.id} />
                <ConfirmButton
                  message={b.detail.cancelConfirm}
                  className="rounded-xl px-3 py-2 text-sm font-medium text-rose-700 ring-1 ring-rose-200 hover:bg-rose-50"
                >
                  {b.detail.cancel}
                </ConfirmButton>
              </form>
            )}
          </section>
        ) : joinVerdict === 'ok' ? (
          <section className="mt-8 rounded-2xl bg-surface p-5 shadow-soft ring-1 ring-ink-100 sm:p-6">
            <h2 className="text-lg font-semibold">{b.detail.requestTitle}</h2>
            {verified && hasName ? (
              <JoinForm locale={locale} planId={plan.id} t={b} />
            ) : (
              <div className="mt-4">
                <ReadinessBanner
                  locale={locale}
                  t={b}
                  verified={verified}
                  hasName={hasName}
                  suspended={facts.suspended}
                />
              </div>
            )}
          </section>
        ) : (
          joinVerdict !== 'own' && (
            <p className="mt-8 rounded-2xl border border-dashed border-ink-200 p-6 text-center text-sm text-ink-500">
              {
                b.errors.join[
                  plan.status === 'full' && joinVerdict === 'closed' ? 'full' : joinVerdict
                ]
              }
            </p>
          )
        )}
      </main>
      <SiteFooter t={t} locale={locale} />
    </>
  );
}
