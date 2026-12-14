import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { AlertTriangle, ArrowRight, CheckCircle2, FileCheck2 } from 'lucide-react';
import { flagEmoji, getFreshness } from '@travelapp/core';
import { format, getMessages, isLocale, plural, regionName, type Locale } from '@travelapp/i18n';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { getCurrentUser, getViewerPassport } from '@/lib/auth/session';
import { listChecklistSummaries } from '@/lib/checklist';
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
  const lists = await listChecklistSummaries(passport, user?.id ?? null);
  const sorted = (lists ?? [])
    .map((c) => ({ ...c, name: regionName(locale, c.destinationCode) }))
    .sort((a, b) => a.name.localeCompare(b.name, locale));

  return (
    <>
      <SiteHeader locale={locale} t={t} user={user} />
      <main id="main" className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-12">
        <div className="flex items-start gap-4">
          <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-brand-50 text-brand-600">
            <FileCheck2 className="size-6" aria-hidden />
          </span>
          <div>
            <h1 className="text-3xl font-extrabold tracking-tight">{v.indexTitle}</h1>
            <p className="mt-1.5 max-w-2xl text-ink-500">
              {format(v.indexSubtitle, {
                passport: `${flagEmoji(passport)} ${regionName(locale, passport)}`,
              })}
            </p>
          </div>
        </div>

        {lists === null && (
          <p
            role="alert"
            className="mt-8 rounded-2xl bg-rose-50 p-5 text-sm text-rose-700 ring-1 ring-rose-200"
          >
            {v.saveError}
          </p>
        )}

        {lists !== null && sorted.length === 0 ? (
          <p className="mt-8 rounded-[1.75rem] border border-dashed border-ink-200 bg-white p-10 text-center text-ink-500">
            {v.indexEmpty}
          </p>
        ) : (
          <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {sorted.map((c) => {
              const stale = getFreshness(c.lastVerifiedAt).status === 'needs_review';
              const p = c.progress;
              return (
                <li key={c.destinationCode}>
                  <Link
                    href={`/${locale}/visa/${c.slug}`}
                    className="group flex h-full flex-col gap-4 rounded-[1.5rem] bg-white p-5 shadow-soft ring-1 ring-ink-100 transition hover:-translate-y-0.5 hover:shadow-lift"
                  >
                    <div className="flex items-center gap-3">
                      <span
                        className="grid size-12 place-items-center rounded-2xl bg-ink-50 text-3xl"
                        aria-hidden
                      >
                        {flagEmoji(c.destinationCode)}
                      </span>
                      <div className="min-w-0">
                        <h2 className="truncate font-semibold">{c.name}</h2>
                        <p className="text-sm text-ink-500">
                          {plural(locale, v.items, c.itemCount)}
                        </p>
                      </div>
                    </div>

                    {p && p.done > 0 && (
                      <div>
                        <p
                          className={`flex items-center gap-1.5 text-xs font-semibold ${p.ready ? 'text-emerald-700' : 'text-ink-500'}`}
                        >
                          {p.ready && <CheckCircle2 className="size-3.5" aria-hidden />}
                          {format(v.progress, { done: p.done, total: p.total })}
                        </p>
                        <div
                          className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-ink-100"
                          aria-hidden
                        >
                          <div
                            className={`h-full rounded-full ${p.ready ? 'bg-emerald-500' : 'bg-brand-600'}`}
                            style={{ width: `${p.percent}%` }}
                          />
                        </div>
                      </div>
                    )}

                    <div className="mt-auto flex items-center justify-between gap-2">
                      {stale ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-700 ring-1 ring-amber-200">
                          <AlertTriangle className="size-3" aria-hidden /> {t.admin.status.stale}
                        </span>
                      ) : (
                        <span />
                      )}
                      <span className="inline-flex items-center gap-1 text-sm font-semibold text-brand-600">
                        {v.open}
                        <ArrowRight
                          className="size-4 transition group-hover:translate-x-0.5"
                          aria-hidden
                        />
                      </span>
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </main>
      <SiteFooter t={t} locale={locale} />
    </>
  );
}
