import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { REQUEST_LIMITS } from '@travelapp/core';
import { getMessages, isLocale } from '@travelapp/i18n';
import { JoinCard } from '@/components/expenses/join';
import { btn } from '@/components/expenses/expense-ui';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { getCurrentUser } from '@/lib/auth/session';
import { previewFor } from '@/lib/expenses';
import { clientIp, withinLimit } from '@/lib/rate-limit';
import { pageMetadata } from '@/lib/seo';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/expenses/join/[token]'>): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  // Never indexed; the token stays out of the canonical URL.
  return pageMetadata(locale, {
    title: getMessages(locale).expenses.join.buddyTitle,
    path: '/expenses/join',
    index: false,
  });
}

/** Invite link: signed-out users see only a sign-in prompt (no trip, owner or member details). */
export default async function JoinInvitePage({
  params,
}: PageProps<'/[locale]/expenses/join/[token]'>) {
  const { locale, token } = await params;
  if (!isLocale(locale)) notFound();
  const t = getMessages(locale);
  const e = t.expenses;
  const user = await getCurrentUser();
  const card = 'rounded-[1.75rem] bg-white p-6 shadow-soft ring-1 ring-ink-100 sm:p-8';
  let body: React.ReactNode;
  if (!user) {
    const next = encodeURIComponent(`/${locale}/expenses/join/${token}`);
    body = (
      <section className={card}>
        <h1 className="text-2xl font-extrabold tracking-tight">{e.join.signIn}</h1>
        <Link href={`/${locale}/sign-in?next=${next}`} className={`${btn.primary} mt-5`}>
          {e.join.signInButton}
        </Link>
      </section>
    );
  } else {
    const allowed =
      (await withinLimit(REQUEST_LIMITS.expenseJoin, `user:${user.id}`)) &&
      (await withinLimit(REQUEST_LIMITS.expenseJoin, `ip:${await clientIp()}`));
    const preview = allowed
      ? await previewFor(locale, user.id, { token })
      : { ok: false as const, code: 'rate_limited', message: e.errors.rate_limited };
    body = preview.ok ? (
      <JoinCard
        locale={locale}
        t={e}
        preview={preview}
        secret={{ token }}
        declineHref={`/${locale}/trips`}
      />
    ) : (
      <section className={card} data-testid="invite-invalid">
        <h1 className="text-2xl font-extrabold tracking-tight">{preview.message}</h1>
        <Link href={`/${locale}/trips`} className={`${btn.secondary} mt-5`}>
          {e.toTrips}
        </Link>
      </section>
    );
  }
  return (
    <>
      <SiteHeader locale={locale} t={t} user={user} />
      <main id="main" className="mx-auto max-w-xl px-4 py-8 sm:px-6 sm:py-12">
        {body}
      </main>
      <SiteFooter locale={locale} t={t} />
    </>
  );
}
