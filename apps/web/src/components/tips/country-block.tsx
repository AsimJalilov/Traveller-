import Link from 'next/link';
import { Lightbulb, Plus } from 'lucide-react';
import { TRAVEL_TIP_LIMITS } from '@travelapp/core';
import { getPrisma, travelTipRepo } from '@travelapp/db';
import { format, getMessages, plural, regionName, type Locale } from '@travelapp/i18n';
import { RetryButton } from '@/components/retry-button';
import { toTipCard, visaFor } from '@/lib/travel-tips';
import { TipSearchBox } from './search-box';
import { TipCard } from './tip-card';
import { TipsDisclaimer, tipsSignInHref } from './ui';

/** "Səyyah məsləhətləri" on the country page: count, compact search, top 3, write. */
export async function CountryTipsBlock({
  locale,
  countryCode,
  slug,
  passport,
  userId,
  className = '',
}: {
  locale: Locale;
  countryCode: string;
  slug: string;
  passport: string;
  userId: string | null;
  className?: string;
}) {
  const m = getMessages(locale);
  const t = m.tips;
  const name = regionName(locale, countryCode);
  const listHref = `/${locale}/country/${slug}/tips`;
  const newHref = `/${locale}/tips/new?country=${countryCode}`;
  const writeHref = userId ? newHref : tipsSignInHref(locale, newHref);
  let data: Awaited<ReturnType<typeof travelTipRepo.listTips>> | null = null;
  try {
    data = await travelTipRepo.listTips(
      getPrisma(),
      { country: countryCode, sort: 'helpful', pageSize: 3 },
      { userId },
    );
  } catch (e) {
    console.error('[tips] country block failed', e instanceof Error ? e.message : e);
  }
  const visa = data ? await visaFor(passport, data.items) : new Map();
  return (
    <section
      aria-labelledby="tips-title"
      className={`rounded-[1.75rem] bg-white p-6 shadow-soft ring-1 ring-ink-100 sm:p-8 ${className}`}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 id="tips-title" className="flex items-center gap-2 text-lg font-bold">
            <Lightbulb aria-hidden className="size-5 text-brand-700" />
            {t.title}
          </h2>
          <p className="mt-1 text-sm text-ink-500">
            {t.blockNote}
            {data && data.total > 0 && <> · {plural(locale, t.count, data.total)}</>}
          </p>
        </div>
        {data && data.total > 0 && (
          <Link
            href={writeHref}
            className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-white px-4 text-sm font-semibold text-ink-900 ring-1 ring-ink-200 hover:bg-ink-50"
          >
            <Plus aria-hidden className="size-4" />
            {t.write}
          </Link>
        )}
      </div>

      {!data ? (
        <div role="alert" className="mt-4 rounded-2xl bg-ink-50 p-5 text-center">
          <p className="font-semibold text-ink-900">{t.errors.loadError}</p>
          <div className="mt-3">
            <RetryButton label={t.errors.retry} />
          </div>
        </div>
      ) : data.total === 0 ? (
        <div className="mt-4 rounded-2xl border border-dashed border-ink-200 p-6 text-center">
          <p className="font-semibold text-ink-900">{t.empty.country}</p>
          <Link
            href={writeHref}
            className="mt-3 inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-brand-600 px-4 text-sm font-semibold text-white hover:bg-brand-700"
          >
            <Plus aria-hidden className="size-4" />
            {t.empty.first}
          </Link>
        </div>
      ) : (
        <>
          <div className="mt-4 max-w-xl">
            <TipSearchBox
              t={t}
              action={listHref}
              q={null}
              compact
              placeholder={format(t.search.placeholderCountry, { country: name })}
            />
          </div>
          <ul className="mt-4 grid gap-4 md:grid-cols-3">
            {data.items.map((tip) => (
              <li key={tip.id}>
                <TipCard
                  t={t}
                  visaTypes={m.visaType}
                  locale={locale}
                  tip={toTipCard(tip, locale, {
                    visa,
                    words: TRAVEL_TIP_LIMITS.compactExcerptWords,
                  })}
                  href={`/${locale}/tips/${tip.id}`}
                  compact
                />
              </li>
            ))}
          </ul>
          <p className="mt-4">
            <Link
              href={listHref}
              className="inline-flex min-h-11 items-center font-semibold text-brand-700 hover:underline"
            >
              {format(t.seeAll, { count: data.total })}
            </Link>
          </p>
        </>
      )}
      <div className="mt-4">
        <TipsDisclaimer text={t.disclaimer} small />
      </div>
    </section>
  );
}
