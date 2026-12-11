import Link from 'next/link';
import { AlertTriangle, CalendarDays, ExternalLink } from 'lucide-react';
import { format, formatDaysAgo, plural, type Locale, type Messages } from '@travelapp/i18n';
import type { Destination } from '@/lib/visa';
import { VisaBadge } from './visa-badge';

export function DestinationGrid({
  t,
  locale,
  items,
  subtitle,
}: {
  t: Messages;
  locale: Locale;
  items: Destination[] | null;
  subtitle: string;
}) {
  const allNeedReview =
    !!items?.length && items.every((i) => i.freshness.status === 'needs_review');

  return (
    <section id="destinations" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-14 sm:px-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">{t.destinations.title}</h2>
          <p className="mt-1.5 text-ink-500">{subtitle}</p>
        </div>
      </div>

      {allNeedReview && (
        <p className="mt-6 flex items-start gap-2 rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-800 ring-1 ring-amber-200">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
          {t.destinations.sampleNotice}
        </p>
      )}

      {items === null ? (
        <EmptyState text={t.destinations.error} />
      ) : items.length === 0 ? (
        <EmptyState text={t.destinations.empty} />
      ) : (
        <ul className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((d) => (
            <li
              key={d.code}
              className="group relative flex flex-col gap-4 rounded-[var(--radius-card)] bg-white p-5 shadow-soft ring-1 ring-ink-100 transition hover:-translate-y-0.5 hover:shadow-lift"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span
                    className="grid size-12 place-items-center rounded-2xl bg-ink-50 text-3xl"
                    aria-hidden
                  >
                    {d.flag}
                  </span>
                  <div>
                    <h3 className="leading-tight font-semibold">
                      {/* Stretched link: the whole card opens the country page */}
                      <Link
                        href={`/${locale}/country/${d.slug}`}
                        className="after:absolute after:inset-0 after:rounded-[var(--radius-card)] group-hover:text-brand-700"
                      >
                        {d.name}
                      </Link>
                    </h3>
                    {d.maxStayDays && (
                      <p className="mt-1 flex items-center gap-1 text-sm text-ink-500">
                        <CalendarDays className="size-3.5" aria-hidden />
                        {plural(locale, t.destinations.maxStay, d.maxStayDays)}
                      </p>
                    )}
                  </div>
                </div>
                <VisaBadge type={d.type} label={t.visaType[d.type]} />
              </div>

              <div className="mt-auto flex items-center justify-between border-t border-ink-100 pt-3 text-xs">
                {d.freshness.status === 'fresh' ? (
                  <span className="text-ink-500">
                    {format(t.freshness.fresh, {
                      when: formatDaysAgo(locale, d.freshness.ageDays),
                    })}
                  </span>
                ) : (
                  <span className="flex items-center gap-1 font-medium text-amber-700">
                    <AlertTriangle className="size-3.5" aria-hidden />
                    {t.freshness.needsReview}
                  </span>
                )}
                <a
                  href={d.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="relative z-10 flex items-center gap-1 text-ink-400 hover:text-brand-600"
                  aria-label={format(t.destinations.sourceLabel, { name: d.name })}
                  title={format(t.destinations.sourceLabel, { name: d.name })}
                >
                  <ExternalLink className="size-3.5" aria-hidden />
                </a>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function EmptyState({ text }: { text: string }) {
  return (
    <p className="mt-6 rounded-[var(--radius-card)] border border-dashed border-ink-200 bg-white/60 px-6 py-12 text-center text-ink-500">
      {text}
    </p>
  );
}
