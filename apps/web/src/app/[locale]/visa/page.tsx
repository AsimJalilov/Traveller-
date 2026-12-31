import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { MAX_ACTIVE_VISA_APPLICATIONS, flagEmoji } from '@travelapp/core';
import { format, getMessages, isLocale, plural, regionName, type Locale } from '@travelapp/i18n';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { InsetList, InsetRow, InsetValueRow } from '@/components/ui/inset-list';
import { PageHeader } from '@/components/ui/page-header';
import { getCurrentUser, getViewerPassport } from '@/lib/auth/session';
import { listChecklistSummaries } from '@/lib/checklist';
import { listApplicationViews } from '@/lib/visa-applications';
import { transitEnabled } from '@/lib/transit';
import { Route } from 'lucide-react';
import { guideDestinations, slugsFor } from '@/lib/visa-guide';
import { pageMetadata } from '@/lib/seo';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: PageProps<'/[locale]/visa'>): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getMessages(locale).visa;
  return pageMetadata(locale, {
    title: t.indexTitle,
    description: format(t.indexSubtitle, { passport: regionName(locale, 'AZ') }),
    path: '/visa',
  });
}

export default async function VisaIndexPage({ params }: PageProps<'/[locale]/visa'>) {
  const { locale: l } = await params;
  if (!isLocale(l)) notFound();
  const locale = l as Locale;
  const t = getMessages(locale);
  const v = t.visa;
  const [passport, user] = await Promise.all([
    getViewerPassport(),
    getCurrentUser().catch(() => null),
  ]);
  const g = t.visaGuide;
  const [lists, guides, applications] = await Promise.all([
    listChecklistSummaries(passport, user?.id ?? null),
    guideDestinations(passport),
    user ? listApplicationViews(user.id).catch(() => []) : Promise.resolve([]),
  ]);
  const appSlugs = await slugsFor(applications.map((a) => a.destinationCode)).catch(
    () => new Map<string, string>(),
  );
  const activeApps = applications.filter((a) => a.decision === 'pending').length;
  const sorted = (lists ?? [])
    .map((c) => ({ ...c, name: regionName(locale, c.destinationCode) }))
    .sort((a, b) => a.name.localeCompare(b.name, locale));

  return (
    <>
      <SiteHeader locale={locale} t={t} user={user} />
      <main id="main" className="mx-auto max-w-3xl space-y-8 px-4 py-8 sm:px-6 sm:py-10">
        <PageHeader
          title={v.indexTitle}
          subtitle={format(v.indexSubtitle, {
            passport: `${flagEmoji(passport)} ${regionName(locale, passport)}`,
          })}
        />

        {transitEnabled() && (
          <InsetList>
            <InsetRow
              href={`/${locale}/transit`}
              icon={<Route className="size-5" />}
              title={t.transit.hub.row}
              subtitle={t.transit.hub.subtitle}
            />
          </InsetList>
        )}

        {user && (
          <InsetList
            id="applications"
            title={g.applications.title}
            footer={format(g.applications.subtitle, {
              count: activeApps,
              max: MAX_ACTIVE_VISA_APPLICATIONS,
            })}
          >
            {applications.length === 0 ? (
              <li className="px-4 py-3 text-body text-secondary-label">{g.applications.empty}</li>
            ) : (
              applications.map((a) => {
                const slug = appSlugs.get(a.destinationCode);
                const status =
                  a.decision !== 'pending'
                    ? g.tracker.decisions[a.decision]
                    : `${format(g.tracker.stepOf, { n: a.position.number, total: a.position.total })} · ${
                        a.position.next ? g.tracker.steps[a.position.next] : ''
                      }`;
                return slug ? (
                  <InsetRow
                    key={a.id}
                    href={`/${locale}/visa/${slug}#tracker`}
                    flag={flagEmoji(a.destinationCode)}
                    title={regionName(locale, a.destinationCode)}
                    subtitle={status}
                  />
                ) : (
                  <InsetValueRow key={a.id} label={regionName(locale, a.destinationCode)}>
                    {status}
                  </InsetValueRow>
                );
              })
            )}
          </InsetList>
        )}

        {lists === null && (
          <p
            role="alert"
            className="rounded-group bg-rose-50 p-4 text-subhead text-rose-700 ring-1 ring-rose-200"
          >
            {v.saveError}
          </p>
        )}

        {lists !== null && sorted.length === 0 ? (
          <p className="rounded-group bg-surface p-8 text-center text-body text-secondary-label ring-1 ring-separator">
            {v.indexEmpty}
          </p>
        ) : (
          <InsetList title={v.listsTitle}>
            {sorted.map((c) => {
              const p = c.progress;
              const parts = [plural(locale, v.items, c.itemCount)];
              if (guides.has(c.destinationCode)) parts.push(g.chip);
              return (
                <InsetRow
                  key={c.destinationCode}
                  href={`/${locale}/visa/${c.slug}`}
                  flag={flagEmoji(c.destinationCode)}
                  title={c.name}
                  subtitle={parts.join(' · ')}
                  value={
                    p && p.done > 0
                      ? `${p.ready ? '✓ ' : ''}${format(v.progress, { done: p.done, total: p.total })}`
                      : undefined
                  }
                />
              );
            })}
          </InsetList>
        )}
      </main>
      <SiteFooter t={t} locale={locale} />
    </>
  );
}
