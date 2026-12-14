import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ShieldCheck } from 'lucide-react';
import { format, formatDate, getMessages, isLocale, type Locale } from '@travelapp/i18n';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { getCurrentUser } from '@/lib/auth/session';
import { PRIVACY_UPDATED, legalInfo } from '@/lib/legal';
import { pageMetadata } from '@/lib/seo';

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/privacy'>): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getMessages(locale).privacy;
  return pageMetadata(locale, { title: t.metaTitle, description: t.intro, path: '/privacy' });
}

type Section = { h: string; p?: Record<string, string>; l?: Record<string, string> };

export default async function PrivacyPage({ params }: PageProps<'/[locale]/privacy'>) {
  const { locale: l } = await params;
  if (!isLocale(l)) notFound();
  const locale = l as Locale;
  const t = getMessages(locale);
  const p = t.privacy;
  const user = await getCurrentUser().catch(() => null);
  const info = legalInfo();
  const vars = {
    company: info.company ?? p.missing.company,
    address: info.address ?? p.missing.address,
    email: info.email ?? p.missing.email,
  };
  const sections = Object.entries(p.sections as Record<string, Section>);

  return (
    <>
      <SiteHeader locale={locale} t={t} user={user} />
      <main id="main" className="mx-auto max-w-3xl px-4 py-8 sm:px-6 sm:py-12">
        <span className="grid size-12 place-items-center rounded-2xl bg-brand-50 text-brand-600">
          <ShieldCheck className="size-6" aria-hidden />
        </span>
        <h1 className="mt-4 text-3xl font-extrabold tracking-tight sm:text-4xl">{p.title}</h1>
        <p className="mt-2 text-sm text-ink-500">
          {format(p.updated, { date: formatDate(locale, new Date(PRIVACY_UPDATED)) })}
        </p>
        <p className="mt-6 text-lg leading-relaxed text-ink-700">{p.intro}</p>

        <nav
          aria-labelledby="privacy-toc"
          className="mt-8 rounded-2xl bg-white p-5 shadow-soft ring-1 ring-ink-100"
        >
          <h2
            id="privacy-toc"
            className="text-sm font-semibold uppercase tracking-wide text-ink-500"
          >
            {p.contents}
          </h2>
          <ol className="mt-3 grid gap-1.5 sm:grid-cols-2">
            {sections.map(([id, s]) => (
              <li key={id}>
                <a href={`#${id}`} className="text-brand-700 hover:underline">
                  {s.h}
                </a>
              </li>
            ))}
          </ol>
        </nav>

        <div className="mt-10 space-y-10">
          {sections.map(([id, s]) => (
            <section key={id} id={id} aria-labelledby={`${id}-h`} className="scroll-mt-24">
              <h2 id={`${id}-h`} className="text-xl font-bold tracking-tight">
                {s.h}
              </h2>
              {Object.values(s.p ?? {}).map((text, i) => (
                <p key={i} className="mt-3 leading-relaxed text-ink-700">
                  {format(text, vars)}
                </p>
              ))}
              {s.l ? (
                <ul className="mt-3 list-disc space-y-2 pl-5 leading-relaxed text-ink-700 marker:text-brand-500">
                  {Object.values(s.l).map((text, i) => (
                    <li key={i}>{format(text, vars)}</li>
                  ))}
                </ul>
              ) : null}
            </section>
          ))}
        </div>
      </main>
      <SiteFooter t={t} locale={locale} />
    </>
  );
}
