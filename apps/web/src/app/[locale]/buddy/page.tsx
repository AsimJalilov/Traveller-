import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ChevronLeft, ChevronRight, Compass, Users } from 'lucide-react';
import { isBuddyVerified } from '@travelapp/core/buddy';
import { buddyRepo, chatRepo, getPrisma, moderationRepo, planRepo } from '@travelapp/db';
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
import { Toast } from '@/components/admin/ui';
import { BuddyTabs, PlanCard, SafetyNote } from '@/components/buddy/plan-ui';
import { ReadinessBanner } from '@/components/buddy/readiness';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { requireUser } from '@/lib/auth/session';
import { pageMetadata } from '@/lib/seo';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/buddy'>): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getMessages(locale).buddy;
  return pageMetadata(locale, {
    title: t.metaTitle,
    description: t.subtitle,
    path: '/buddy',
    index: false,
  });
}

/** The next twelve months, for the month filter. */
function nextMonths(now = new Date()) {
  return Array.from({ length: 12 }, (_, i) => {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + i, 1));
    return { value: d.toISOString().slice(0, 7), date: d };
  });
}

export default async function BuddyBrowsePage({
  params,
  searchParams,
}: PageProps<'/[locale]/buddy'>) {
  const { locale: l } = await params;
  if (!isLocale(l)) notFound();
  const locale = l as Locale;
  const sp = await searchParams;
  const user = await requireUser(locale, '/buddy');
  const t = getMessages(locale);
  const b = t.buddy;
  const db = getPrisma();

  const destination =
    typeof sp.destination === 'string' && /^[A-Z]{2}$/.test(sp.destination) ? sp.destination : '';
  const month = typeof sp.month === 'string' && /^\d{4}-\d{2}$/.test(sp.month) ? sp.month : '';
  const page = Math.max(1, Number(sp.page) || 1);

  const hideOwners = await moderationRepo.blockedEitherWay(db, user.id);
  const [facts, list, destinations] = await Promise.all([
    buddyRepo.trustFacts(db, user.id),
    planRepo.listPlans(db, { destination, month, page, hideOwners }),
    planRepo.planDestinations(db),
  ]);
  const verified = isBuddyVerified(facts);
  const destOptions = destinations
    .map((d) => ({ ...d, name: regionName(locale, d.code) }))
    .sort((a, b2) => a.name.localeCompare(b2.name, locale));
  const pageHref = (p: number) => {
    const q = new URLSearchParams();
    if (destination) q.set('destination', destination);
    if (month) q.set('month', month);
    if (p > 1) q.set('page', String(p));
    const s = q.toString();
    return `/${locale}/buddy${s ? `?${s}` : ''}`;
  };

  const summaries = await chatRepo.ratingSummaries(
    getPrisma(),
    list.items.map((p) => p.ownerId),
  );
  const ratingText = (id: string) => {
    const r = summaries.get(id);
    return r
      ? plural(locale, b.rating.summary, r.count, {
          average: formatNumber(locale, r.average, { minimumFractionDigits: 1 }),
        })
      : null;
  };
  return (
    <>
      <SiteHeader locale={locale} t={t} user={user} />
      <main id="main" className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-12">
        <div className="flex items-start gap-4">
          <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-brand-50 text-brand-600">
            <Users className="size-6" aria-hidden />
          </span>
          <div>
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{b.plans.title}</h1>
            <p className="mt-1 text-ink-500">{b.subtitle}</p>
          </div>
        </div>

        <div className="mt-6 space-y-4">
          <Toast kind={typeof sp.toast === 'string' ? sp.toast : undefined} t={b.toastPlans} />
          <BuddyTabs locale={locale} t={b} current="browse" />
          <ReadinessBanner
            locale={locale}
            t={b}
            verified={verified}
            hasName={!!user.displayName?.trim()}
            suspended={facts.suspended}
          />
          <SafetyNote t={b} />
        </div>

        <form
          method="get"
          className="mt-6 flex flex-col gap-3 rounded-2xl bg-white p-4 shadow-soft ring-1 ring-ink-100 sm:flex-row sm:items-end"
        >
          <label className="block flex-1 text-sm font-medium text-ink-700">
            {b.plans.destination}
            <select
              name="destination"
              defaultValue={destination}
              className="mt-1.5 w-full rounded-xl border-0 bg-ink-50 px-3 py-2.5 text-sm ring-1 ring-ink-200 focus:ring-2 focus:ring-brand-500"
            >
              <option value="">{b.plans.anyDestination}</option>
              {destOptions.map((d) => (
                <option key={d.code} value={d.code}>
                  {`${d.name} (${d.count})`}
                </option>
              ))}
            </select>
          </label>
          <label className="block flex-1 text-sm font-medium text-ink-700">
            {b.plans.month}
            <select
              name="month"
              defaultValue={month}
              className="mt-1.5 w-full rounded-xl border-0 bg-ink-50 px-3 py-2.5 text-sm ring-1 ring-ink-200 focus:ring-2 focus:ring-brand-500"
            >
              <option value="">{b.plans.anyMonth}</option>
              {nextMonths().map((m) => (
                <option key={m.value} value={m.value}>
                  {formatDate(locale, m.date, { month: 'long', year: 'numeric' })}
                </option>
              ))}
            </select>
          </label>
          <button className="rounded-xl bg-ink-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-ink-700">
            {b.plans.apply}
          </button>
        </form>

        {list.items.length === 0 ? (
          <div className="mt-8 rounded-2xl border border-dashed border-ink-200 p-10 text-center">
            <Compass className="mx-auto size-8 text-ink-300" aria-hidden />
            <p className="mt-3 text-ink-500">{b.plans.empty}</p>
          </div>
        ) : (
          <ul className="mt-6 grid gap-4 sm:grid-cols-2">
            {list.items.map((p) => (
              <PlanCard key={p.id} plan={p} locale={locale} t={b} rating={ratingText(p.ownerId)} />
            ))}
          </ul>
        )}

        {list.pages > 1 && (
          <nav
            className="mt-8 flex items-center justify-center gap-2"
            aria-label={format(t.admin.table.page, { page, pages: list.pages })}
          >
            {page > 1 && (
              <Link
                href={pageHref(page - 1)}
                className="grid size-10 place-items-center rounded-full ring-1 ring-ink-200 hover:bg-ink-50"
                aria-label={t.admin.table.prev}
              >
                <ChevronLeft className="size-4" aria-hidden />
              </Link>
            )}
            <span className="text-sm text-ink-600">{`${page} / ${list.pages}`}</span>
            {page < list.pages && (
              <Link
                href={pageHref(page + 1)}
                className="grid size-10 place-items-center rounded-full ring-1 ring-ink-200 hover:bg-ink-50"
                aria-label={t.admin.table.next}
              >
                <ChevronRight className="size-4" aria-hidden />
              </Link>
            )}
          </nav>
        )}
      </main>
      <SiteFooter t={t} locale={locale} />
    </>
  );
}
