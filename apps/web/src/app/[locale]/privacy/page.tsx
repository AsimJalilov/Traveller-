import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { format, formatDate, getMessages, isLocale, type Locale } from '@travelapp/i18n';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { DisclosureCard } from '@/components/ui/disclosure';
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
      <main id="main" className="mx-auto max-w-[68ch] px-4 py-8 sm:px-6 sm:py-12">
        <h1 className="text-large-title text-label lg:text-[2.5rem] lg:leading-[3rem]">
          {p.title}
        </h1>
        <p className="mt-1 text-subhead text-secondary-label">
          {format(p.updated, { date: formatDate(locale, new Date(PRIVACY_UPDATED)) })}
        </p>
        <p className="mt-6 text-body leading-relaxed text-ink-700">{p.intro}</p>

        <nav aria-label={p.contents} className="mt-8">
          <DisclosureCard title={p.contents}>
            <ol className="divide-y divide-separator px-4">
              {sections.map(([id, s]) => (
                <li key={id}>
                  <a
                    href={`#${id}`}
                    className="flex min-h-11 items-center text-body text-tint hover:underline"
                  >
                    {s.h}
                  </a>
                </li>
              ))}
            </ol>
          </DisclosureCard>
        </nav>

        <div className="mt-10 space-y-10">
          {sections.map(([id, s]) => (
            <section key={id} id={id} aria-labelledby={`${id}-h`} className="scroll-mt-24">
              <h2 id={`${id}-h`} className="text-title-3 text-label">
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
