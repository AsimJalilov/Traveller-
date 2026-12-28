import Link from 'next/link';
import { BadgeCheck, History, Lightbulb, MapPin, ThumbsUp } from 'lucide-react';
import { format, plural, type Locale } from '@travelapp/i18n';
import { VisaBadge } from '@/components/visa-badge';
import type { TipCard as TipCardData } from '@/lib/travel-tips';
import { Highlight } from './highlight';
import { TIP_CATEGORY_ICONS, type TipsT } from './ui';

/** A tip in a list: one link (the title, stretched over the card). */
export function TipCard({
  t,
  visaTypes,
  locale,
  tip,
  href,
  compact = false,
  headingLevel = 'h3',
}: {
  t: TipsT;
  visaTypes: Record<string, string>;
  locale: Locale;
  tip: TipCardData;
  href: string;
  compact?: boolean;
  headingLevel?: 'h2' | 'h3';
}) {
  const Icon = TIP_CATEGORY_ICONS[tip.category] ?? Lightbulb;
  const H = headingLevel;
  return (
    <article
      data-tip-id={tip.id}
      className="relative flex h-full flex-col rounded-card bg-white p-5 shadow-soft ring-1 ring-ink-100 focus-within:ring-2 focus-within:ring-brand-600"
    >
      <div className="flex items-center justify-between gap-3 text-sm font-semibold text-ink-700">
        <span className="inline-flex min-w-0 items-center gap-1.5">
          <Icon aria-hidden className="size-4 shrink-0 text-brand-700" />
          <span className="truncate">{t.categories[tip.category]}</span>
        </span>
        {tip.language !== locale && (
          <span
            className="rounded-md bg-ink-100 px-1.5 py-0.5 text-xs font-bold text-ink-700"
            title={format(t.card.languageLabel, { language: t.languages[tip.language] })}
          >
            <span aria-hidden>{tip.language.toUpperCase()}</span>
            <span className="sr-only">
              {format(t.card.languageLabel, { language: t.languages[tip.language] })}
            </span>
          </span>
        )}
      </div>
      <H
        className="mt-2 line-clamp-2 text-base font-bold break-words text-ink-900"
        lang={tip.language}
      >
        <Link
          href={href}
          className="after:absolute after:inset-0 after:rounded-card focus-visible:outline-none"
        >
          <Highlight text={tip.title} ranges={tip.titleRanges} />
        </Link>
      </H>
      <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-ink-500">
        {tip.city && (
          <span className="inline-flex items-center gap-1">
            <MapPin aria-hidden className="size-3.5" />
            <Highlight text={tip.city} ranges={tip.cityRanges} />
          </span>
        )}
        <span>{format(t.card.visit, { month: tip.visitLabel })}</span>
        <span>{format(t.card.readingTime, { minutes: tip.readingMinutes })}</span>
        {tip.old && (
          <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-800">
            <History aria-hidden className="size-3.5" />
            {t.oldVisit}
          </span>
        )}
      </p>
      <p className="mt-3 text-[15px] leading-6 break-words text-ink-700" lang={tip.language}>
        <Highlight text={tip.excerpt} ranges={tip.excerptRanges} />
      </p>
      {tip.mentionsVisa && !compact && (
        <p className="mt-3 flex flex-wrap items-center gap-2 text-xs text-ink-700">
          {tip.visa && (
            <VisaBadge type={tip.visa.type} label={visaTypes[tip.visa.type] ?? tip.visa.type} />
          )}
          <span>{t.card.visaCardNote}</span>
        </p>
      )}
      <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-4 text-sm text-ink-700">
        <span className="inline-flex min-w-0 items-center gap-1.5">
          <span className="truncate font-semibold text-ink-900">{tip.author.displayName}</span>
          {tip.author.phoneVerified && (
            <span className="inline-flex items-center gap-1 text-ink-500">
              <BadgeCheck aria-hidden className="size-4 text-emerald-700" />
              {t.card.phoneVerified}
            </span>
          )}
        </span>
        <span className="inline-flex items-center gap-1.5 font-semibold">
          <ThumbsUp aria-hidden className="size-4 text-brand-700" />
          {plural(locale, t.card.helpfulCount, tip.helpfulCount)}
        </span>
      </div>
    </article>
  );
}
