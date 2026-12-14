import Link from 'next/link';
import { ChevronDown, ExternalLink } from 'lucide-react';
import { VISA_TYPES, type VisaType } from '@travelapp/core';
import { format, formatDate, plural, type Locale, type Messages } from '@travelapp/i18n';
import type { Destination } from '@/lib/visa';
import { VisaBadge } from './visa-badge';

/** Category order on the page: easiest entry first. */
const ORDER: VisaType[] = ['visa_free', 'visa_on_arrival', 'evisa', 'eta', 'visa_required'];

const ACCENT: Record<VisaType, string> = {
  visa_free: 'bg-visa-free',
  visa_on_arrival: 'bg-visa-arrival',
  evisa: 'bg-visa-evisa',
  eta: 'bg-visa-eta',
  visa_required: 'bg-visa-required',
};

const MFA_URL = 'https://mfa.gov.az/en/category/visa/visa-free-countries';

/**
 * Every destination for the passport, grouped by entry rule. Each group is a native
 * <details> element, so the full list opens on tap without JavaScript.
 */
export function VisaCategoryList({
  t,
  locale,
  items,
  passportName,
  source,
}: {
  t: Messages;
  locale: Locale;
  items: Destination[] | null;
  passportName: string;
  /** The newest source date and URL among the rules, shown under the list. */
  source: { url: string; date: Date } | null;
}) {
  const v = t.visaList;
  const groups = ORDER.filter((type) => VISA_TYPES.includes(type)).map((type) => ({
    type,
    items: (items ?? []).filter((d) => d.type === type),
  }));

  return (
    <section id="destinations" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-14 sm:px-6">
      <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">{v.title}</h2>
      <p className="mt-1.5 max-w-2xl text-ink-500">
        {v.subtitle} {format(v.otherPassport, { passport: passportName })}
      </p>

      {items === null ? (
        <p className="mt-6 rounded-[var(--radius-card)] border border-dashed border-ink-200 bg-white/60 px-6 py-12 text-center text-ink-500">
          {t.destinations.error}
        </p>
      ) : (
        <div className="mt-6 grid gap-3">
          {groups.map(({ type, items: list }) => (
            <details
              key={type}
              open={type === 'visa_free'}
              className="group overflow-hidden rounded-[var(--radius-card)] bg-white shadow-soft ring-1 ring-ink-100"
            >
              <summary className="flex cursor-pointer list-none items-center gap-4 px-5 py-4 hover:bg-ink-50/60 [&::-webkit-details-marker]:hidden">
                <span aria-hidden className={`h-10 w-1.5 shrink-0 rounded-full ${ACCENT[type]}`} />
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span className="text-lg font-semibold">{t.visaType[type]}</span>
                    <span className="text-sm font-medium text-ink-500">
                      {plural(locale, v.count, list.length)}
                    </span>
                  </span>
                  <span className="mt-0.5 block text-sm text-ink-500">{v.desc[type]}</span>
                </span>
                <ChevronDown
                  aria-hidden
                  className="size-5 shrink-0 text-ink-400 transition group-open:rotate-180"
                />
              </summary>

              {list.length > 0 && (
                <ul className="grid gap-x-6 border-t border-ink-100 px-5 py-4 sm:grid-cols-2 lg:grid-cols-3">
                  {list.map((d) => (
                    <li key={d.code}>
                      <Link
                        href={`/${locale}/country/${d.slug}`}
                        className="-mx-2 flex items-center gap-3 rounded-xl px-2 py-2 hover:bg-ink-50"
                      >
                        <span aria-hidden className="text-2xl leading-none">
                          {d.flag}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-medium">{d.name}</span>
                          {d.maxStayDays ? (
                            <span className="block text-xs text-ink-500">
                              {format(v.stay, { count: d.maxStayDays })}
                            </span>
                          ) : null}
                        </span>
                        {d.freshness.status !== 'fresh' && (
                          <VisaBadge type="evisa" label={t.freshness.needsReview} />
                        )}
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </details>
          ))}
        </div>
      )}

      {source && (
        <p className="mt-5 text-sm text-ink-500">
          {format(v.source, {
            source: new URL(source.url).hostname,
            date: formatDate(locale, source.date),
          })}{' '}
          <a
            href={MFA_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-medium text-brand-700 hover:underline"
          >
            {v.official}
            <ExternalLink aria-hidden className="size-3.5" />
          </a>
        </p>
      )}
    </section>
  );
}
