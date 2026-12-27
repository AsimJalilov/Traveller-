import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { LayoutGrid, Plus, SearchX } from 'lucide-react';
import { discountCodeRepo, getPrisma } from '@travelapp/db';
import { format, getMessages, isLocale } from '@travelapp/i18n';
import { CodeList } from '@/components/discount-codes/code-list';
import { BrandFilter, CategoryFilter, SearchSort } from '@/components/discount-codes/filters';
import { CATEGORY_ICONS, Disclaimer, signInHref } from '@/components/discount-codes/ui';
import { RetryButton } from '@/components/retry-button';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { getCurrentUser } from '@/lib/auth/session';
import { discountCodesEnabled, listHref, parseListParams, toCard } from '@/lib/discount-codes';
import { pageMetadata } from '@/lib/seo';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/discount-codes'>): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale) || !discountCodesEnabled()) return {};
  const t = getMessages(locale).discountCodes;
  // Codes are for members: never indexed and not in the sitemap.
  return pageMetadata(locale, {
    title: t.title,
    description: t.subtitle,
    path: '/discount-codes',
    index: false,
  });
}

export default async function DiscountCodesPage({
  params,
  searchParams,
}: PageProps<'/[locale]/discount-codes'>) {
  const { locale } = await params;
  if (!isLocale(locale) || !discountCodesEnabled()) notFound();
  const sp = await searchParams;
  const t = getMessages(locale);
  const tc = t.discountCodes;
  const user = await getCurrentUser().catch(() => null);
  const f = parseListParams(sp);
  const here = listHref(locale, f);
  const loginHref = signInHref(locale, here);
  const newHref = `/${locale}/discount-codes/new${f.category ? `?category=${f.category}` : ''}`;
  const shareHref = user ? newHref : signInHref(locale, newHref);

  let data: Awaited<ReturnType<typeof discountCodeRepo.listCodes>> | null = null;
  try {
    data = await discountCodeRepo.listCodes(getPrisma(), f, { userId: user?.id ?? null });
  } catch (e) {
    console.error('[discount-codes] list failed', e instanceof Error ? e.message : e);
  }

  const plain: Record<string, string> = {};
  if (f.category) plain.category = f.category;
  if (f.brand) plain.brand = f.brand;
  if (f.q) plain.q = f.q;
  if (f.sort !== 'best') plain.sort = f.sort;
  const brandLabel = data?.brands.find((b) => b.key === f.brand)?.label ?? f.brand ?? '';
  const CatIcon = CATEGORY_ICONS[f.category ?? 'all'] ?? LayoutGrid;

  return (
    <>
      <SiteHeader locale={locale} t={t} user={user} />
      <main id="main" className="mx-auto w-full max-w-6xl space-y-5 px-4 py-8 sm:px-6 sm:py-10">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <h1 tabIndex={-1} className="text-3xl font-bold tracking-tight">
              {tc.title}
            </h1>
            <p className="mt-2 max-w-2xl text-ink-700">{tc.subtitle}</p>
            {!user && <p className="mt-1 text-sm text-ink-500">{tc.signedOutHint}</p>}
          </div>
          <div className="flex shrink-0 flex-col gap-2 sm:items-end">
            <Link
              href={shareHref}
              className="inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl bg-white px-4 text-sm font-semibold text-ink-900 ring-1 ring-ink-200 hover:bg-ink-50 sm:w-auto"
            >
              <Plus aria-hidden className="size-4" />
              {tc.share}
            </Link>
            {user && (
              <Link
                href={`/${locale}/discount-codes/mine`}
                className="inline-flex min-h-11 items-center justify-center px-2 text-sm font-semibold text-brand-700 hover:underline"
              >
                {tc.mine}
              </Link>
            )}
          </div>
        </div>

        <Disclaimer text={tc.disclaimer} />

        <CategoryFilter t={tc} locale={locale} f={f} />
        {f.category && data && data.brands.length >= 2 && (
          <BrandFilter t={tc} locale={locale} f={f} brands={data.brands} />
        )}
        <SearchSort t={tc} locale={locale} f={f} />

        {!data ? (
          <div
            role="alert"
            className="rounded-card bg-white p-6 text-center shadow-soft ring-1 ring-ink-100"
          >
            <p className="font-semibold text-ink-900">{tc.errors.loadError}</p>
            <div className="mt-4">
              <RetryButton label={tc.retry} />
            </div>
          </div>
        ) : data.total === 0 ? (
          <div className="rounded-card bg-white p-8 text-center shadow-soft ring-1 ring-ink-100">
            {f.q ? (
              <>
                <SearchX aria-hidden className="mx-auto size-8 text-ink-500" />
                <p className="mt-3 text-lg font-semibold">{tc.empty.noResults}</p>
                <p className="mt-1 text-ink-700">{tc.empty.noResultsHint}</p>
                <Link
                  href={listHref(locale, { ...f, q: null })}
                  className="mt-4 inline-flex min-h-11 items-center rounded-xl bg-white px-4 text-sm font-semibold ring-1 ring-ink-200 hover:bg-ink-50"
                >
                  {tc.empty.clearSearch}
                </Link>
              </>
            ) : f.brand ? (
              <>
                <CatIcon aria-hidden className="mx-auto size-8 text-ink-500" />
                <p className="mt-3 text-lg font-semibold">
                  {format(tc.empty.brand, { brand: brandLabel })}
                </p>
                <Link
                  href={listHref(locale, { ...f, brand: null })}
                  className="mt-4 inline-flex min-h-11 items-center rounded-xl bg-white px-4 text-sm font-semibold ring-1 ring-ink-200 hover:bg-ink-50"
                >
                  {tc.allBrands}
                </Link>
              </>
            ) : (
              <>
                <CatIcon aria-hidden className="mx-auto size-8 text-ink-500" />
                <p className="mt-3 text-lg font-semibold">{tc.empty.category}</p>
                <p className="mt-1 text-ink-700">{tc.empty.hint}</p>
                <Link
                  href={shareHref}
                  className="mt-4 inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-brand-600 px-4 text-sm font-semibold text-white hover:bg-brand-700"
                >
                  <Plus aria-hidden className="size-4" />
                  {tc.share}
                </Link>
              </>
            )}
          </div>
        ) : (
          <CodeList
            key={JSON.stringify(plain)}
            t={tc}
            locale={locale}
            initial={data.items.map((c) => toCard(c, locale))}
            nextCursor={data.nextCursor}
            total={data.total}
            params={plain}
            signedIn={!!user}
            signInHref={loginHref}
          />
        )}
      </main>
      <SiteFooter t={t} locale={locale} />
    </>
  );
}
