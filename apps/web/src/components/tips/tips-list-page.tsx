import Link from 'next/link';
import { ArrowLeft, ChevronRight, Plus, SearchX } from 'lucide-react';
import { getPrisma, travelTipRepo } from '@travelapp/db';
import { format, plural, regionName, type Locale, type Messages } from '@travelapp/i18n';
import { RetryButton } from '@/components/retry-button';
import { countryOptions } from '@/lib/admin';
import type { AppUser } from '@/lib/auth/session';
import { tipsHref, toTipCard, visaFor, hasFilters, type TipParams } from '@/lib/travel-tips';
import { TipCategoryChips, TipCityChips, TipLanguageChips, TipSelect } from './filters';
import { TipSearchBox } from './search-box';
import { TipList } from './tip-list';
import { resultBucket } from '@/lib/travel-tips-href';
import { TrackTipEvent } from './track-tip';
import { TipsDisclaimer, tipsSignInHref } from './ui';

/** The section page and the country tips page share this layout. */
export async function TipsListPage({
  m,
  locale,
  user,
  passport,
  p,
  country,
}: {
  m: Messages;
  locale: Locale;
  user: AppUser | null;
  passport: string;
  p: TipParams;
  /** Set on `/country/[slug]/tips`. */
  country?: { code: string; slug: string } | null;
}) {
  const t = m.tips;
  const withCountry = !country;
  const base = country ? `/${locale}/country/${country.slug}/tips` : `/${locale}/tips`;
  const list = { base, withCountry };
  const f = {
    country: p.country,
    city: p.city,
    category: p.category,
    lang: p.lang,
    q: p.q,
    sortParam: p.sortParam,
  };
  const href = (x: Partial<typeof f>) => tipsHref(base, { ...f, ...x }, withCountry);
  const name = country ? regionName(locale, country.code) : null;
  const newHref = `/${locale}/tips/new${p.country ? `?country=${p.country}` : ''}`;
  const writeHref = user ? newHref : tipsSignInHref(locale, newHref);
  const db = getPrisma();

  let data: Awaited<ReturnType<typeof travelTipRepo.listTips>> | null = null;
  let cities: { key: string; label: string; count: number }[] = [];
  try {
    if (!p.queryTooLong) {
      [data, cities] = await Promise.all([
        travelTipRepo.listTips(
          db,
          {
            country: p.country,
            cityKey: p.city,
            category: p.category,
            language: p.lang,
            terms: p.terms,
            sort: p.sort,
          },
          { userId: user?.id ?? null },
        ),
        p.country ? travelTipRepo.cityChips(db, p.country, 0) : Promise.resolve([]),
      ]);
    } else data = { items: [], total: 0, nextCursor: null };
  } catch (e) {
    console.error('[tips] list failed', e instanceof Error ? e.message : e);
  }
  const visa = data ? await visaFor(passport, data.items) : new Map();
  const countries = withCountry ? await countryOptions(locale) : [];

  const plain: Record<string, string> = {};
  if (p.country) plain.country = p.country;
  if (p.city) plain.city = p.city;
  if (p.category) plain.category = p.category;
  if (p.lang) plain.lang = p.lang;
  if (p.q) plain.q = p.q;
  if (p.sortParam) plain.sort = p.sortParam;

  const filtered = hasFilters(p, withCountry);
  const sorts = p.terms.length
    ? (['relevance', 'helpful', 'new'] as const)
    : (['helpful', 'new'] as const);
  const sortDefault = p.terms.length ? 'relevance' : 'helpful';

  // Rendered twice (desktop aside + phone column, one hidden): ids must stay unique.
  const sortSelect = (at: 'side' | 'main') => (
    <TipSelect
      id={`tips-sort-${at}`}
      label={t.filters.sort}
      value={p.sort}
      options={sorts.map((s) => ({
        value: s,
        label: t.sort[s],
        href: href({ sortParam: s === sortDefault ? null : s }),
      }))}
    />
  );
  const countrySelect = (at: 'side' | 'main') =>
    withCountry ? (
      <TipSelect
        id={`tips-country-${at}`}
        label={t.filters.country}
        value={p.country ?? ''}
        icon
        options={[
          { value: '', label: t.filters.allCountries, href: href({ country: null, city: null }) },
          ...countries.map((c) => ({
            value: c.code,
            label: c.name,
            href: href({ country: c.code, city: null }),
          })),
        ]}
      />
    ) : null;

  const countLine = data && (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <p aria-live="polite" className="text-sm font-semibold text-ink-700">
        {p.q
          ? plural(locale, t.search.resultCount, data.total).replace('{q}', p.q)
          : plural(locale, t.count, data.total)}
      </p>
      {filtered && (
        <Link
          href={href({
            country: country ? p.country : null,
            city: null,
            category: null,
            lang: null,
            q: null,
            sortParam: null,
          })}
          className="inline-flex min-h-11 items-center text-sm font-semibold text-brand-700 hover:underline"
        >
          {t.filters.clear}
        </Link>
      )}
    </div>
  );

  return (
    <main id="main" className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
      {country && name && (
        <nav aria-label="breadcrumb" className="mb-3 text-sm text-ink-500">
          <ol className="flex flex-wrap items-center gap-1">
            <li>
              <Link href={`/${locale}/country/${country.slug}`} className="hover:underline">
                {name}
              </Link>
            </li>
            <li aria-hidden>
              <ChevronRight className="size-3.5" />
            </li>
            <li aria-current="page" className="font-semibold text-ink-700">
              {t.title}
            </li>
          </ol>
        </nav>
      )}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h1 tabIndex={-1} className="text-3xl font-bold tracking-tight break-words">
            {name ? format(t.countryTitle, { country: name }) : t.title}
          </h1>
          <p className="mt-2 max-w-2xl text-ink-700">{t.intro}</p>
        </div>
        <div className="flex shrink-0 flex-col gap-2 sm:items-end">
          <Link
            href={writeHref}
            className="inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl bg-white px-4 text-sm font-semibold text-ink-900 ring-1 ring-ink-200 hover:bg-ink-50 sm:w-auto lg:bg-brand-600 lg:text-white lg:ring-brand-600 lg:hover:bg-brand-700"
          >
            <Plus aria-hidden className="size-4" />
            {t.write}
          </Link>
          {user && (
            <Link
              href={`/${locale}/tips/mine`}
              className="inline-flex min-h-11 items-center justify-center px-2 text-sm font-semibold text-brand-700 hover:underline"
            >
              {t.mineLink}
            </Link>
          )}
        </div>
      </div>

      <div className="mt-6 lg:grid lg:grid-cols-[280px_minmax(0,1fr)] lg:gap-8">
        <aside aria-label={t.filters.title} className="hidden space-y-5 lg:block">
          {countrySelect('side')}
          <div>
            <p className="mb-1.5 text-sm font-semibold text-ink-700">{t.filters.category}</p>
            <TipCategoryChips t={t} f={f} list={list} vertical />
          </div>
          <div>
            <p className="mb-1.5 text-sm font-semibold text-ink-700">{t.filters.language}</p>
            <TipLanguageChips t={t} f={f} list={list} />
          </div>
          {sortSelect('side')}
        </aside>

        <div className="min-w-0 space-y-4">
          <TipSearchBox
            t={t}
            action={base}
            q={p.q}
            keep={{
              country: withCountry ? p.country : null,
              category: p.category,
              city: p.city,
              lang: p.lang,
            }}
            clearHref={href({ q: null, sortParam: null })}
            placeholder={name ? format(t.search.placeholderCountry, { country: name }) : undefined}
            error={p.queryTooLong ? t.search.tooLong : null}
          />
          <div className="space-y-3 lg:hidden">
            {countrySelect('main')}
            <TipCategoryChips t={t} f={f} list={list} />
            <TipLanguageChips t={t} f={f} list={list} />
          </div>
          {p.country && (
            <TipCityChips
              t={t}
              locale={locale}
              f={f}
              list={list}
              top={cities.slice(0, 8)}
              all={cities}
            />
          )}
          <div className="lg:hidden">{sortSelect('main')}</div>

          {data && p.q && (
            <TrackTipEvent
              event="travel_tip_searched"
              props={{ results: resultBucket(data.total) }}
            />
          )}
          {!data ? (
            <div
              role="alert"
              className="rounded-card bg-white p-6 text-center shadow-soft ring-1 ring-ink-100"
            >
              <p className="font-semibold text-ink-900">{t.errors.loadError}</p>
              <div className="mt-4">
                <RetryButton label={t.errors.retry} />
              </div>
            </div>
          ) : data.total === 0 ? (
            <>
              {countLine}
              <div className="rounded-card bg-white p-8 text-center shadow-soft ring-1 ring-ink-100">
                {filtered ? (
                  <>
                    <SearchX aria-hidden className="mx-auto size-8 text-ink-500" />
                    <p className="mt-3 text-lg font-semibold break-words">
                      {p.q ? format(t.empty.noResults, { q: p.q }) : t.empty.noFilterResults}
                    </p>
                    {p.q && <p className="mt-1 text-ink-700">{t.empty.searchHint}</p>}
                    <div className="mt-4 flex flex-col items-center justify-center gap-2 sm:flex-row">
                      <Link
                        href={href({
                          country: country ? p.country : null,
                          city: null,
                          category: null,
                          lang: null,
                          q: null,
                          sortParam: null,
                        })}
                        className="inline-flex min-h-11 items-center rounded-xl bg-white px-4 text-sm font-semibold ring-1 ring-ink-200 hover:bg-ink-50"
                      >
                        {t.filters.clear}
                      </Link>
                      {country && p.q && (
                        <Link
                          href={tipsHref(`/${locale}/tips`, { q: p.q })}
                          className="inline-flex min-h-11 items-center rounded-xl bg-white px-4 text-sm font-semibold ring-1 ring-ink-200 hover:bg-ink-50"
                        >
                          {t.empty.searchEverywhere}
                        </Link>
                      )}
                    </div>
                  </>
                ) : (
                  <>
                    <p className="text-lg font-semibold">
                      {country ? t.empty.country : t.empty.all}
                    </p>
                    <Link
                      href={writeHref}
                      className="mt-4 inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-brand-600 px-4 text-sm font-semibold text-white hover:bg-brand-700"
                    >
                      <Plus aria-hidden className="size-4" />
                      {t.empty.first}
                    </Link>
                  </>
                )}
              </div>
            </>
          ) : (
            <>
              {countLine}
              <TipList
                key={JSON.stringify(plain)}
                t={t}
                visaTypes={m.visaType}
                locale={locale}
                initial={data.items.map((tip) => toTipCard(tip, locale, { terms: p.terms, visa }))}
                nextCursor={data.nextCursor}
                params={plain}
                q={p.q}
              />
            </>
          )}
          <TipsDisclaimer text={t.disclaimer} />
          {country && name && (
            <p>
              <Link
                href={`/${locale}/country/${country.slug}`}
                className="inline-flex min-h-11 items-center gap-1.5 font-semibold text-brand-700 hover:underline"
              >
                <ArrowLeft aria-hidden className="size-4" />
                {format(t.backToCountry, { country: name })}
              </Link>
            </p>
          )}
        </div>
      </div>
    </main>
  );
}
