import Link from 'next/link';
import { Pencil } from 'lucide-react';
import { GUIDE_SEED_VERIFIER, flagEmoji } from '@travelapp/core';
import { getPrisma, visaGuideRepo } from '@travelapp/db';
import { format, getMessages, regionName, type Locale } from '@travelapp/i18n';
import { GuideStatusPills } from '@/components/admin/guide-pills';
import { PageTitle, Toast } from '@/components/admin/ui';

export const dynamic = 'force-dynamic';

const TABS = ['all', 'shared', 'countries', 'us', 'gb'] as const;
type Tab = (typeof TABS)[number];

/** Review queue first (source changed → unreachable → stale), then by record. */
export default async function VisaGuidesPage({
  params,
  searchParams,
}: PageProps<'/[locale]/admin/visa-guides'>) {
  const locale = (await params).locale as Locale;
  const sp = await searchParams;
  const tab: Tab = TABS.find((x) => x === sp.tab) ?? 'all';
  const m = getMessages(locale);
  const t = m.admin.visaGuide;
  const kindLabel = (k: string) => (k === 'tourist' ? m.visaGuide.kindTourist : k);
  const rows = await visaGuideRepo.adminListGuides(getPrisma());
  const shown = rows.filter((r) =>
    tab === 'all'
      ? true
      : tab === 'shared'
        ? !!r.groupCode
        : tab === 'us'
          ? r.destinationCode === 'US'
          : tab === 'gb'
            ? r.destinationCode === 'GB'
            : !!r.destinationCode && r.destinationCode !== 'US' && r.destinationCode !== 'GB',
  );

  const main = shown.filter((r) => !r.optional);
  const extras = shown.filter((r) => r.optional);
  const guideCard = (r: (typeof rows)[number]) => (
    <li
      key={r.id}
      className={`rounded-2xl bg-surface p-5 shadow-soft ring-1 ${r.review ? 'ring-amber-200' : 'ring-ink-100'}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-semibold">
            <span aria-hidden>{r.destinationCode ? flagEmoji(r.destinationCode) : '🇪🇺'} </span>
            {r.destinationCode ? regionName(locale, r.destinationCode) : t.sharedName}
            <span className="ml-2 text-xs font-normal text-ink-500">
              {r.passportCountryCode} · {kindLabel(r.visaKind)}
            </span>
          </p>
          <p className="mt-1 text-xs text-ink-500">
            {format(t.counts, {
              steps: r._count.steps,
              mistakes: r._count.mistakes,
              fees: r._count.fees,
            })}
          </p>
        </div>
        <Link
          href={`/${locale}/admin/visa-guides/${r.id}`}
          className="inline-flex min-h-11 items-center gap-1 rounded-lg px-3 text-sm font-semibold text-brand-700 hover:bg-brand-50"
        >
          <Pencil className="size-4" aria-hidden /> {t.edit}
        </Link>
      </div>
      <div className="mt-3">
        <GuideStatusPills
          t={t}
          status={r.status}
          review={r.review}
          hasPublished={r.hasPublished}
          neverVerified={r.verifiedBy === GUIDE_SEED_VERIFIER}
        />
      </div>
    </li>
  );

  return (
    <>
      <PageTitle title={t.title} />
      <Toast kind={typeof sp.toast === 'string' ? sp.toast : undefined} t={t.toast} />
      <p className="max-w-3xl text-sm text-ink-500">{t.intro}</p>
      <nav aria-label={t.title} className="mt-5 flex flex-wrap gap-2">
        {TABS.map((x) => (
          <Link
            key={x}
            href={`/${locale}/admin/visa-guides${x === 'all' ? '' : `?tab=${x}`}`}
            aria-current={tab === x ? 'page' : undefined}
            className={`inline-flex min-h-11 items-center rounded-full px-4 text-sm font-semibold ring-1 ${
              tab === x
                ? 'bg-ink-900 text-on-fill ring-ink-900'
                : 'bg-surface text-ink-700 ring-ink-200'
            }`}
          >
            {t.tabs[x]}
          </Link>
        ))}
      </nav>
      <ul className="mt-5 grid gap-3 md:grid-cols-2">{main.map(guideCard)}</ul>
      {extras.length > 0 && (
        <details className="mt-6 rounded-2xl bg-surface p-5 ring-1 ring-ink-100">
          <summary className="min-h-11 cursor-pointer py-2 font-semibold">
            {`${t.optionalTitle} (${extras.length})`}
          </summary>
          <p className="mt-1 max-w-3xl text-sm text-ink-500">{t.optionalHint}</p>
          <ul className="mt-4 grid gap-3 md:grid-cols-2">{extras.map(guideCard)}</ul>
        </details>
      )}
    </>
  );
}
