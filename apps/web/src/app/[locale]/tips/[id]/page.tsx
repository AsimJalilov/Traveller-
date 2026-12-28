import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import {
  BadgeCheck,
  ChevronRight,
  CircleCheck,
  EyeOff,
  History,
  Lightbulb,
  MapPin,
  Pencil,
  ShieldAlert,
} from 'lucide-react';
import { highlightRanges, searchTerms } from '@travelapp/core';
import { getPrisma, travelTipRepo } from '@travelapp/db';
import { format, getMessages, isLocale, plural, regionName } from '@travelapp/i18n';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { Highlight } from '@/components/tips/highlight';
import { OwnerActions, ReportTip, VoteButton } from '@/components/tips/tip-actions';
import { TipCard } from '@/components/tips/tip-card';
import { TrackTipEvent } from '@/components/tips/track-tip';
import {
  TIP_CATEGORY_ICONS,
  TipsDisclaimer,
  tipStatusText,
  tipsSignInHref,
} from '@/components/tips/ui';
import { VisaBadge } from '@/components/visa-badge';
import { getCurrentUser, getViewerPassport, isStaff } from '@/lib/auth/session';
import { pageMetadata } from '@/lib/seo';
import { toTipCard, travelTipsEnabled, visaFor } from '@/lib/travel-tips';

export const dynamic = 'force-dynamic';

async function load(id: string) {
  const user = await getCurrentUser().catch(() => null);
  const tip = await travelTipRepo.getTip(getPrisma(), id, {
    userId: user?.id ?? null,
    isAdmin: isStaff(user),
  });
  return { user, tip };
}

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/tips/[id]'>): Promise<Metadata> {
  const { locale, id } = await params;
  if (!isLocale(locale) || !travelTipsEnabled()) return {};
  const { tip } = await load(id).catch(() => ({ tip: null }));
  if (!tip) return {};
  return pageMetadata(locale, {
    title: tip.title,
    description: tip.body.slice(0, 150),
    path: `/tips/${id}`,
    index: false,
  });
}

export default async function TipPage({ params, searchParams }: PageProps<'/[locale]/tips/[id]'>) {
  const { locale, id } = await params;
  if (!isLocale(locale) || !travelTipsEnabled()) notFound();
  const sp = await searchParams;
  const { user, tip } = await load(id);
  if (!tip) notFound();
  const m = getMessages(locale);
  const t = m.tips;
  const passport = await getViewerPassport();
  const q = typeof sp.q === 'string' ? sp.q.slice(0, 100) : '';
  const terms = searchTerms(q);
  const visa = await visaFor(passport, [tip]);
  const card = toTipCard(tip, locale, { visa, terms });
  const countryName = regionName(locale, tip.countryCode);
  const countryHref = `/${locale}/country/${tip.countrySlug}`;
  const here = `/${locale}/tips/${tip.id}`;
  const loginHref = user ? undefined : tipsSignInHref(locale, here);
  const Icon = TIP_CATEGORY_ICONS[tip.category] ?? Lightbulb;
  const hidden = tip.status === 'hidden';
  const related = hidden
    ? null
    : await travelTipRepo
        .listTips(
          getPrisma(),
          { country: tip.countryCode, sort: 'helpful', pageSize: 3, excludeId: tip.id },
          { userId: user?.id ?? null },
        )
        .catch(() => null);
  const relatedVisa = related ? await visaFor(passport, related.items) : new Map();
  const toast = sp.published ? t.form.published : sp.saved ? t.form.saved : null;

  return (
    <>
      <SiteHeader locale={locale} t={m} user={user} />
      <main id="main" className="mx-auto w-full max-w-3xl px-4 py-8 sm:px-6 sm:py-10">
        <TrackTipEvent
          event="travel_tip_viewed"
          props={{ country: tip.countryCode, category: tip.category, language: tip.language }}
        />
        {toast && (
          <p
            role="status"
            className="mb-5 flex flex-wrap items-center gap-2 rounded-2xl bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800 ring-1 ring-emerald-200"
          >
            <CircleCheck aria-hidden className="size-4" />
            {toast}
            <Link href={`/${locale}/tips/mine`} className="ml-auto underline underline-offset-2">
              {t.form.publishedLink}
            </Link>
          </p>
        )}
        <nav aria-label="breadcrumb" className="text-sm text-ink-500">
          <ol className="flex flex-wrap items-center gap-1">
            <li>
              <Link
                href={countryHref}
                className="inline-flex min-h-11 items-center hover:underline"
              >
                {countryName}
              </Link>
            </li>
            <li aria-hidden>
              <ChevronRight className="size-3.5" />
            </li>
            <li>
              <Link
                href={`${countryHref}/tips`}
                className="inline-flex min-h-11 items-center hover:underline"
              >
                {t.title}
              </Link>
            </li>
          </ol>
        </nav>

        {hidden && (
          <div className="mt-3 rounded-2xl bg-rose-50 px-4 py-3 text-sm text-rose-900 ring-1 ring-rose-200">
            <p className="inline-flex items-center gap-1.5 font-bold">
              <EyeOff aria-hidden className="size-4" />
              {t.status.hidden}
            </p>
            <p className="mt-1">{tipStatusText(t, tip.statusReason)}</p>
          </div>
        )}

        <article className="mt-3">
          <div className="flex items-center justify-between gap-3 text-sm font-semibold text-ink-700">
            <span className="inline-flex items-center gap-1.5">
              <Icon aria-hidden className="size-4 text-brand-700" />
              {t.categories[tip.category]}
            </span>
            {tip.language !== locale && (
              <span className="rounded-md bg-ink-100 px-1.5 py-0.5 text-xs font-bold">
                {format(t.card.languageLabel, { language: t.languages[tip.language] })}
              </span>
            )}
          </div>
          <h1
            tabIndex={-1}
            lang={tip.language}
            className="mt-2 text-3xl font-bold tracking-tight break-words text-ink-900"
          >
            <Highlight text={tip.title} ranges={highlightRanges(tip.title, terms)} />
          </h1>
          <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink-500">
            {tip.city && (
              <span className="inline-flex items-center gap-1">
                <MapPin aria-hidden className="size-3.5" />
                {tip.city}
              </span>
            )}
            <span>{format(t.card.visit, { month: card.visitLabel })}</span>
            <span>{format(t.card.readingTime, { minutes: card.readingMinutes })}</span>
            {tip.editedAt && (
              <span className="inline-flex items-center gap-1">
                <Pencil aria-hidden className="size-3.5" />
                {t.edited}
              </span>
            )}
            {card.old && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-800">
                <History aria-hidden className="size-3.5" />
                {t.oldVisit}
              </span>
            )}
          </p>
          <p className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-ink-700">
            <span className="font-semibold text-ink-900">{tip.author.displayName}</span>
            {tip.author.phoneVerified && (
              <span className="inline-flex items-center gap-1">
                <BadgeCheck aria-hidden className="size-4 text-emerald-700" />
                {t.card.phoneVerified}
              </span>
            )}
            {/* Own line on phones (a wrapped leading "·" looked broken), inline from sm. */}
            <span className="basis-full text-ink-500 sm:basis-auto">
              <span aria-hidden className="hidden sm:inline">
                {'· '}
              </span>
              {format(t.card.authorStats, {
                tips: tip.author.tipCount,
                helpful: tip.author.helpfulTotal,
              })}
            </span>
          </p>

          {tip.mentionsVisa && (
            <div className="mt-5 rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-900 ring-1 ring-amber-200">
              <p className="flex items-start gap-2">
                <ShieldAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
                <span>{t.visaDisclaimer}</span>
              </p>
              {card.visa ? (
                <p className="mt-2 flex flex-wrap items-center gap-2 pl-6">
                  <span>
                    {format(t.visaOfficial, {
                      passport: regionName(locale, passport),
                      visaType: '',
                    }).replace(/:\s*$/, ':')}
                  </span>
                  <VisaBadge type={card.visa.type} label={m.visaType[card.visa.type]} />
                  {card.visa.maxStayDays && (
                    <span>· {format(t.visaMaxStay, { days: card.visa.maxStayDays })}</span>
                  )}
                </p>
              ) : (
                <p className="mt-2 pl-6">{t.visaNoRule}</p>
              )}
              <p className="mt-1 pl-6">
                <Link
                  href={countryHref}
                  className="inline-flex min-h-11 items-center font-semibold underline underline-offset-2"
                >
                  {t.visaLink}
                </Link>
              </p>
            </div>
          )}

          <div
            lang={tip.language}
            className="mt-6 max-w-[68ch] text-[17px] leading-7 break-words whitespace-pre-line text-ink-900"
          >
            <Highlight text={tip.body} ranges={highlightRanges(tip.body, terms)} />
          </div>

          {!hidden && (
            <div className="mt-8 flex flex-wrap items-start gap-3 border-t border-ink-100 pt-5">
              {tip.isOwner ? (
                <>
                  <p className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-ink-700">
                    {plural(locale, t.card.helpfulCount, tip.helpfulCount)}
                  </p>
                  <OwnerActions t={t} locale={locale} tipId={tip.id} canEdit />
                </>
              ) : (
                <>
                  <VoteButton
                    t={t}
                    tipId={tip.id}
                    initialCount={tip.helpfulCount}
                    initialVoted={tip.viewerVoted}
                    signInHref={loginHref}
                  />
                  <ReportTip
                    t={t}
                    tipId={tip.id}
                    initialReported={tip.viewerReported}
                    signInHref={loginHref}
                  />
                </>
              )}
            </div>
          )}
          {hidden && tip.isOwner && (
            <div className="mt-8 border-t border-ink-100 pt-5">
              <OwnerActions t={t} locale={locale} tipId={tip.id} canEdit={false} />
            </div>
          )}
        </article>

        <div className="mt-6">
          <TipsDisclaimer text={t.disclaimer} />
        </div>

        {related && related.items.length > 0 && (
          <section aria-labelledby="related-title" className="mt-10">
            <h2 id="related-title" className="text-lg font-bold">
              {t.related}
            </h2>
            <ul className="mt-4 grid gap-4">
              {related.items.map((r) => (
                <li key={r.id}>
                  <TipCard
                    t={t}
                    visaTypes={m.visaType}
                    locale={locale}
                    tip={toTipCard(r, locale, { visa: relatedVisa })}
                    href={`/${locale}/tips/${r.id}`}
                  />
                </li>
              ))}
            </ul>
          </section>
        )}
      </main>
      <SiteFooter t={m} locale={locale} />
    </>
  );
}
