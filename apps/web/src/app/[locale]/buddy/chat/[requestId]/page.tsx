import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { AlertTriangle, ArrowLeft, Flag, Lock, ShieldCheck } from 'lucide-react';
import { chatRisks } from '@travelapp/core/buddy';
import { chatRepo, getPrisma } from '@travelapp/db';
import {
  format,
  formatDate,
  getMessages,
  isLocale,
  regionName,
  type Locale,
} from '@travelapp/i18n';
import { ChatComposer, ScrollToEnd } from '@/components/buddy/chat-composer';
import { tripDates } from '@/components/buddy/plan-ui';
import { SiteHeader } from '@/components/site-header';
import { requireUser } from '@/lib/auth/session';
import { pageMetadata } from '@/lib/seo';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/buddy/chat/[requestId]'>): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getMessages(locale).buddy;
  return pageMetadata(locale, { title: t.chat.title, path: '/buddy/mine', index: false });
}

export default async function ChatPage({ params }: PageProps<'/[locale]/buddy/chat/[requestId]'>) {
  const { locale: l, requestId } = await params;
  if (!isLocale(l)) notFound();
  const locale = l as Locale;
  const user = await requireUser(locale, `/buddy/chat/${requestId}`);
  const t = getMessages(locale);
  const b = t.buddy;
  const db = getPrisma();
  const c = await chatRepo.conversation(db, requestId, user.id);
  if (!c) notFound();
  await chatRepo.markRead(db, requestId, user.id);

  const place = c.plan.city
    ? `${c.plan.city}, ${regionName(locale, c.plan.destinationCode)}`
    : regionName(locale, c.plan.destinationCode);
  const time = (d: Date) =>
    formatDate(locale, d, {
      hour: '2-digit',
      minute: '2-digit',
      day: 'numeric',
      month: 'short',
      timeZone: 'Asia/Baku',
    });

  return (
    <>
      <SiteHeader locale={locale} t={t} user={user} />
      <main id="main" className="mx-auto flex max-w-2xl flex-col px-0 py-0 sm:px-6 sm:py-8">
        <div className="flex flex-1 flex-col bg-surface sm:rounded-2xl sm:shadow-soft sm:ring-1 sm:ring-ink-100">
          <header className="flex items-center gap-3 border-b border-ink-100 p-4">
            <Link
              href={`/${locale}/buddy/plans/${c.plan.id}`}
              aria-label={b.detail.back}
              className="grid size-9 place-items-center rounded-full hover:bg-ink-50"
            >
              <ArrowLeft className="size-5" aria-hidden />
            </Link>
            <div className="min-w-0 flex-1">
              <h1 className="truncate font-semibold">
                <Link href={`/${locale}/buddy/members/${c.other.id}`} className="hover:underline">
                  {format(b.chat.with, { name: c.other.displayName ?? '' })}
                </Link>
              </h1>
              <p className="truncate text-xs text-ink-500">
                {`${place} · ${tripDates(locale, c.plan.startDate, c.plan.endDate)}`}
              </p>
            </div>
            <Link
              href={`/${locale}/buddy/report?plan=${c.plan.id}&user=${c.other.id}`}
              className="inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 text-xs font-medium text-ink-500 hover:bg-rose-50 hover:text-rose-700"
            >
              <Flag className="size-3.5" aria-hidden /> {b.chat.report}
            </Link>
          </header>

          <p className="m-4 mb-0 flex items-start gap-2 rounded-xl bg-amber-50 px-3 py-2.5 text-xs text-amber-900 ring-1 ring-amber-200">
            <ShieldCheck className="mt-0.5 size-4 shrink-0" aria-hidden /> {b.chat.safety}
          </p>

          <ol className="flex-1 space-y-3 p-4" aria-live="polite" aria-label={b.chat.title}>
            {c.messages.length === 0 && (
              <li className="py-10 text-center text-sm text-ink-500">{b.chat.empty}</li>
            )}
            {c.messages.map((m) => {
              const risks = chatRisks(m.body);
              return (
                <li key={m.id} className={`flex flex-col ${m.mine ? 'items-end' : 'items-start'}`}>
                  <div
                    className={`max-w-[85%] rounded-2xl px-3.5 py-2 text-sm break-words whitespace-pre-line ${m.mine ? 'rounded-br-md bg-brand-600 text-on-fill' : 'rounded-bl-md bg-ink-100 text-ink-900'}`}
                  >
                    <span className="sr-only">{`${m.mine ? b.chat.you : (c.other.displayName ?? '')}: `}</span>
                    {m.body}
                  </div>
                  <span className="mt-0.5 text-[11px] text-ink-500">{time(m.createdAt)}</span>
                  {risks.map((r) => (
                    <p
                      key={r}
                      role="note"
                      className="mt-1 flex max-w-[85%] items-start gap-1.5 rounded-lg bg-rose-50 px-2.5 py-1.5 text-xs text-rose-800 ring-1 ring-rose-200"
                    >
                      <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                      {b.chat.risk[r]}
                    </p>
                  ))}
                </li>
              );
            })}
            <li>
              <ScrollToEnd count={c.messages.length} />
            </li>
          </ol>

          {c.access === 'open' ? (
            <ChatComposer locale={locale} requestId={requestId} t={b} />
          ) : (
            <p className="flex items-center gap-2 border-t border-ink-100 p-4 text-sm text-ink-500">
              <Lock className="size-4" aria-hidden /> {b.chat.readOnly}
            </p>
          )}
        </div>
      </main>
    </>
  );
}
