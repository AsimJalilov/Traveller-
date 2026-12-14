import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ChevronRight, Inbox } from 'lucide-react';
import { flagEmoji } from '@travelapp/core';
import { chatRepo, getPrisma, moderationRepo, planRepo } from '@travelapp/db';
import {
  format,
  getMessages,
  isLocale,
  plural,
  regionName,
  type Locale,
  type Messages,
} from '@travelapp/i18n';
import { Toast } from '@/components/admin/ui';
import { BuddyTabs, tripDates } from '@/components/buddy/plan-ui';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { requireUser } from '@/lib/auth/session';
import { pageMetadata } from '@/lib/seo';
import { unblockAction } from '../moderation-actions';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/buddy/mine'>): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getMessages(locale).buddy;
  return pageMetadata(locale, { title: t.mine.title, path: '/buddy/mine', index: false });
}

function Row({
  href,
  code,
  title,
  sub,
  badge,
  tone,
}: {
  href: string;
  code: string;
  title: string;
  sub: string;
  badge: string;
  tone: 'attention' | 'good' | 'muted';
}) {
  const toneCls = {
    attention: 'bg-amber-50 text-amber-800 ring-amber-200',
    good: 'bg-emerald-50 text-emerald-800 ring-emerald-200',
    muted: 'bg-ink-50 text-ink-600 ring-ink-200',
  }[tone];
  return (
    <li>
      <Link
        href={href}
        className="flex items-center gap-3 rounded-2xl bg-white p-4 shadow-soft ring-1 ring-ink-100 hover:bg-ink-50/50"
      >
        <span className="text-2xl" aria-hidden>
          {flagEmoji(code)}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold break-words">{title}</span>
          <span className="block text-sm text-ink-500">{sub}</span>
        </span>
        <span
          className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ${toneCls}`}
        >
          {badge}
        </span>
        <ChevronRight className="size-4 shrink-0 text-ink-400" aria-hidden />
      </Link>
    </li>
  );
}

function Empty({ text }: { text: string }) {
  return (
    <p className="mt-3 flex items-center gap-2 rounded-2xl border border-dashed border-ink-200 p-5 text-sm text-ink-500">
      <Inbox className="size-4" aria-hidden /> {text}
    </p>
  );
}

export default async function MinePage({
  params,
  searchParams,
}: PageProps<'/[locale]/buddy/mine'>) {
  const { locale: l } = await params;
  if (!isLocale(l)) notFound();
  const locale = l as Locale;
  const sp = await searchParams;
  const user = await requireUser(locale, '/buddy/mine');
  const t = getMessages(locale);
  const b: Messages['buddy'] = t.buddy;
  const db = getPrisma();
  const [plans, requests, blocks, chats] = await Promise.all([
    planRepo.myPlans(db, user.id),
    planRepo.myRequests(db, user.id),
    moderationRepo.myBlocks(db, user.id),
    chatRepo.myConversations(db, user.id),
  ]);
  const place = (code: string, city: string | null) =>
    city ? `${city}, ${regionName(locale, code)}` : regionName(locale, code);

  return (
    <>
      <SiteHeader locale={locale} t={t} user={user} />
      <main id="main" className="mx-auto max-w-3xl px-4 py-8 sm:px-6 sm:py-12">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{b.mine.title}</h1>
        <div className="mt-6">
          <Toast kind={typeof sp.toast === 'string' ? sp.toast : undefined} t={b.toastPlans} />
          <BuddyTabs locale={locale} t={b} current="mine" />
        </div>

        <section className="mt-8" aria-labelledby="my-plans">
          <h2 id="my-plans" className="text-lg font-semibold">
            {b.mine.plans}
          </h2>
          {plans.length === 0 ? (
            <Empty text={b.mine.emptyPlans} />
          ) : (
            <ul className="mt-3 space-y-3">
              {plans.map((p) => {
                const pending = p.requests.filter((r) => r.status === 'pending').length;
                return (
                  <Row
                    key={p.id}
                    href={`/${locale}/buddy/plans/${p.id}`}
                    code={p.destinationCode}
                    title={place(p.destinationCode, p.city)}
                    sub={tripDates(locale, p.startDate, p.endDate)}
                    badge={
                      pending > 0
                        ? plural(locale, b.mine.pending, pending)
                        : b.detail.status[p.status]
                    }
                    tone={pending > 0 ? 'attention' : p.status === 'open' ? 'good' : 'muted'}
                  />
                );
              })}
            </ul>
          )}
        </section>

        <section className="mt-10" aria-labelledby="my-requests">
          <h2 id="my-requests" className="text-lg font-semibold">
            {b.mine.requests}
          </h2>
          {requests.length === 0 ? (
            <Empty text={b.mine.emptyRequests} />
          ) : (
            <ul className="mt-3 space-y-3">
              {requests.map((r) => (
                <Row
                  key={r.id}
                  href={`/${locale}/buddy/plans/${r.planId}`}
                  code={r.plan.destinationCode}
                  title={place(r.plan.destinationCode, r.plan.city)}
                  sub={`${tripDates(locale, r.plan.startDate, r.plan.endDate)} · ${r.plan.owner.displayName ?? ''}`}
                  badge={b.detail.requestStatus[r.status]}
                  tone={
                    r.status === 'accepted'
                      ? 'good'
                      : r.status === 'pending'
                        ? 'attention'
                        : 'muted'
                  }
                />
              ))}
            </ul>
          )}
        </section>

        <section className="mt-10" aria-labelledby="my-chats">
          <h2 id="my-chats" className="text-lg font-semibold">
            {b.chat.conversations}
          </h2>
          {chats.length === 0 ? (
            <Empty text={b.chat.noConversations} />
          ) : (
            <ul className="mt-3 divide-y divide-ink-100 rounded-2xl bg-white shadow-soft ring-1 ring-ink-100">
              {chats.map((c) => (
                <li key={c.requestId}>
                  <Link
                    href={`/${locale}/buddy/chat/${c.requestId}`}
                    className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-ink-50"
                  >
                    <span className="min-w-0">
                      <span className="block font-medium">
                        {format(b.chat.with, { name: c.other.displayName ?? '' })}
                      </span>
                      <span className="block truncate text-sm text-ink-500">
                        {place(c.plan.destinationCode, c.plan.city)}
                      </span>
                    </span>
                    {c.unread > 0 && (
                      <span className="shrink-0 rounded-full bg-brand-600 px-2.5 py-0.5 text-xs font-semibold text-white">
                        {plural(locale, b.chat.unread, c.unread)}
                      </span>
                    )}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="mt-10" aria-labelledby="my-blocks">
          <h2 id="my-blocks" className="text-lg font-semibold">
            {b.blocked.title}
          </h2>
          {blocks.length === 0 ? (
            <Empty text={b.blocked.empty} />
          ) : (
            <ul className="mt-3 divide-y divide-ink-100 rounded-2xl bg-white shadow-soft ring-1 ring-ink-100">
              {blocks.map((x) => (
                <li key={x.blockedId} className="flex items-center justify-between gap-3 px-4 py-3">
                  <span className="font-medium">{x.blocked.displayName}</span>
                  <form action={unblockAction}>
                    <input type="hidden" name="locale" value={locale} />
                    <input type="hidden" name="userId" value={x.blockedId} />
                    <button className="rounded-xl px-3 py-1.5 text-sm font-medium text-ink-700 ring-1 ring-ink-200 hover:bg-ink-50">
                      {b.blocked.unblock}
                    </button>
                  </form>
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>
      <SiteFooter t={t} locale={locale} />
    </>
  );
}
