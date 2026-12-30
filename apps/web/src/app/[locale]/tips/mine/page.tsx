import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { CircleCheck, EyeOff, Plus } from 'lucide-react';
import { getPrisma, travelTipRepo } from '@travelapp/db';
import { format, getMessages, isLocale } from '@travelapp/i18n';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { OwnerActions } from '@/components/tips/tip-actions';
import { TipCard } from '@/components/tips/tip-card';
import { tipStatusText } from '@/components/tips/ui';
import { getViewerPassport, requireUser } from '@/lib/auth/session';
import { pageMetadata } from '@/lib/seo';
import { toTipCard, travelTipsEnabled, visaFor } from '@/lib/travel-tips';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/tips/mine'>): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale) || !travelTipsEnabled()) return {};
  const t = getMessages(locale).tips;
  return pageMetadata(locale, { title: t.mine.title, path: '/tips/mine', index: false });
}

export default async function MyTipsPage({
  params,
  searchParams,
}: PageProps<'/[locale]/tips/mine'>) {
  const { locale } = await params;
  if (!isLocale(locale) || !travelTipsEnabled()) notFound();
  const sp = await searchParams;
  const user = await requireUser(locale, '/tips/mine');
  const m = getMessages(locale);
  const t = m.tips;
  const data = await travelTipRepo.myTips(getPrisma(), user.id);
  const visa = await visaFor(await getViewerPassport(), data.items);
  return (
    <>
      <SiteHeader locale={locale} t={m} user={user} />
      <main id="main" className="mx-auto w-full max-w-4xl space-y-5 px-4 py-8 sm:px-6 sm:py-10">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h1
              tabIndex={-1}
              className="text-large-title text-label lg:text-[2.5rem] lg:leading-[3rem]"
            >
              {t.mine.title}
            </h1>
            <p className="mt-2 text-sm text-ink-700">
              {format(t.mine.counters, {
                published: data.publishedCount,
                today: data.todayCount,
              })}
            </p>
          </div>
          <Link
            href={`/${locale}/tips/new`}
            className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-brand-600 px-4 text-sm font-semibold text-on-fill hover:bg-brand-700"
          >
            <Plus aria-hidden className="size-4" />
            {t.write}
          </Link>
        </div>
        {sp.deleted && (
          <p
            role="status"
            className="rounded-2xl bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800 ring-1 ring-emerald-200"
          >
            {t.mine.deleted}
          </p>
        )}
        {data.items.length === 0 ? (
          <div className="rounded-group bg-surface p-8 text-center ring-1 ring-separator">
            <p className="text-lg font-semibold">{t.empty.mine}</p>
            <Link
              href={`/${locale}/tips/new`}
              className="mt-4 inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-brand-600 px-4 text-sm font-semibold text-on-fill hover:bg-brand-700"
            >
              <Plus aria-hidden className="size-4" />
              {t.empty.mineCta}
            </Link>
          </div>
        ) : (
          <ul className="grid gap-4 md:grid-cols-2">
            {data.items.map((tip) => (
              <li key={tip.id} className="flex flex-col gap-2">
                {tip.status === 'published' ? (
                  <p className="inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-700">
                    <CircleCheck aria-hidden className="size-4" />
                    {t.status.published}
                  </p>
                ) : (
                  <div className="text-sm">
                    <p className="inline-flex items-center gap-1.5 font-semibold text-rose-700">
                      <EyeOff aria-hidden className="size-4" />
                      {t.status.hidden}
                    </p>
                    <p className="text-ink-700">{tipStatusText(t, tip.statusReason)}</p>
                  </div>
                )}
                <TipCard
                  t={t}
                  visaTypes={m.visaType}
                  locale={locale}
                  tip={toTipCard(tip, locale, { visa })}
                  href={`/${locale}/tips/${tip.id}`}
                  headingLevel="h2"
                />
                <OwnerActions
                  t={t}
                  locale={locale}
                  tipId={tip.id}
                  canEdit={tip.status === 'published'}
                  afterDelete={`/${locale}/tips/mine?deleted=1`}
                />
              </li>
            ))}
          </ul>
        )}
      </main>
      <SiteFooter t={m} locale={locale} />
    </>
  );
}
