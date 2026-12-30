import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, BadgeCheck, Star } from 'lucide-react';
import { chatRepo, getPrisma, moderationRepo } from '@travelapp/db';
import {
  format,
  formatDate,
  formatNumber,
  getMessages,
  isLocale,
  plural,
  regionName,
  type Locale,
} from '@travelapp/i18n';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { requireUser } from '@/lib/auth/session';
import { pageMetadata } from '@/lib/seo';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/buddy/members/[id]'>): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getMessages(locale).buddy;
  return pageMetadata(locale, { title: t.title, path: '/buddy', index: false });
}

function Stars({ n, label }: { n: number; label: string }) {
  return (
    <span className="inline-flex" role="img" aria-label={label}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Star
          key={i}
          className={`size-4 ${i <= n ? 'fill-amber-400 text-amber-500' : 'text-ink-200'}`}
          aria-hidden
        />
      ))}
    </span>
  );
}

export default async function MemberPage({ params }: PageProps<'/[locale]/buddy/members/[id]'>) {
  const { locale: l, id } = await params;
  if (!isLocale(l)) notFound();
  const locale = l as Locale;
  const user = await requireUser(locale, `/buddy/members/${id}`);
  const t = getMessages(locale);
  const b = t.buddy;
  const db = getPrisma();
  const p = await chatRepo.memberProfile(db, id);
  // Suspended members and members you blocked (or who blocked you) aren't shown.
  if (
    !p ||
    (id !== user.id &&
      (p.buddySuspension || (await moderationRepo.isBlockedEitherWay(db, user.id, id))))
  )
    notFound();
  const verified = p.identity?.status === 'approved';

  return (
    <>
      <SiteHeader locale={locale} t={t} user={user} />
      <main id="main" className="mx-auto max-w-2xl px-4 py-8 sm:px-6 sm:py-12">
        <Link
          href={`/${locale}/buddy`}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-700 hover:text-ink-900"
        >
          <ArrowLeft className="size-4" aria-hidden /> {b.member.back}
        </Link>
        <section className="mt-4 flex items-center gap-4 rounded-2xl bg-surface p-5 shadow-soft ring-1 ring-ink-100">
          <span className="grid size-16 shrink-0 place-items-center rounded-full bg-brand-50 text-2xl font-bold text-brand-700">
            {(p.displayName ?? '?').slice(0, 1).toUpperCase()}
          </span>
          <div className="min-w-0">
            <h1 className="flex items-center gap-2 text-xl font-bold">
              <span className="truncate">{p.displayName}</span>
              {verified && (
                <BadgeCheck className="size-5 text-emerald-600" aria-label={b.plans.verified} />
              )}
            </h1>
            <p className="text-sm text-ink-500">
              {format(b.plans.memberSince, {
                date: formatDate(locale, p.createdAt, { month: 'long', year: 'numeric' }),
              })}
            </p>
            <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
              {p.summary ? (
                <span className="inline-flex items-center gap-1 font-semibold">
                  <Star className="size-4 fill-amber-400 text-amber-500" aria-hidden />
                  {plural(locale, b.rating.summary, p.summary.count, {
                    average: formatNumber(locale, p.summary.average, { minimumFractionDigits: 1 }),
                  })}
                </span>
              ) : (
                <span className="text-ink-500">{b.rating.none}</span>
              )}
              <span className="text-ink-500">
                {plural(locale, b.member.plans, p._count.tripPlans)}
              </span>
            </p>
          </div>
        </section>

        <h2 className="mt-8 text-lg font-semibold">{b.member.reviews}</h2>
        {p.ratingsReceived.length === 0 ? (
          <p className="mt-3 rounded-2xl border border-dashed border-ink-200 p-6 text-center text-sm text-ink-500">
            {b.member.noReviews}
          </p>
        ) : (
          <ul className="mt-3 space-y-3">
            {p.ratingsReceived.map((r, i) => (
              <li key={i} className="rounded-2xl bg-surface p-4 shadow-soft ring-1 ring-ink-100">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Stars n={r.stars} label={plural(locale, b.rating.star, r.stars)} />
                  <span className="text-xs text-ink-500">
                    {`${format(b.member.trip, { destination: regionName(locale, r.plan.destinationCode) })} · ${formatDate(locale, r.createdAt, { month: 'short', year: 'numeric' })}`}
                  </span>
                </div>
                {r.comment && <p className="mt-2 text-sm break-words text-ink-900">{r.comment}</p>}
                <p className="mt-1 text-xs text-ink-500">{r.rater.displayName}</p>
              </li>
            ))}
          </ul>
        )}
      </main>
      <SiteFooter t={t} locale={locale} />
    </>
  );
}
