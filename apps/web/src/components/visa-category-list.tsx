import Link from 'next/link';
import type { ReactNode } from 'react';
import { ChevronDown, ExternalLink, FileText } from 'lucide-react';
import { VISA_TYPES, type VisaType } from '@travelapp/core';
import { format, plural, type Locale, type Messages } from '@travelapp/i18n';
import type { Destination } from '@/lib/visa';
import { BlockedCountryChip, PassportBanner } from '@/components/passport/passport-ui';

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
 * Every destination for the passport, grouped by entry rule, plus destinations that accept
 * another country's visa and a general documents guide. Each group is a native <details>
 * element, so the full list opens on tap without JavaScript.
 */
export function VisaCategoryList({
  t,
  locale,
  items,
  passportName,
  passport,
}: {
  t: Messages;
  locale: Locale;
  items: Destination[] | null;
  passportName: string;
  /** Signed-in user with an expiry date: blocked countries (verified rules) or expired. */
  passport?: { blocked: ReadonlySet<string>; expired: boolean } | null;
}) {
  const v = t.visaList;
  const groups = ORDER.filter((type) => VISA_TYPES.includes(type)).map((type) => ({
    type,
    items: (items ?? []).filter((d) => d.type === type),
  }));
  const thirdCountry = (items ?? []).filter((d) => d.altEntry);
  const visaNames = (d: Destination) =>
    (d.altEntry?.visas ?? []).map((code) => v.visaNames[code]).join(', ');

  return (
    <section id="destinations" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-14 sm:px-6">
      <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">{v.title}</h2>
      <p className="mt-1.5 max-w-2xl text-ink-500">
        {v.subtitle} {format(v.otherPassport, { passport: passportName })}
      </p>

      {passport && (
        <div className="mt-6">
          <PassportBanner
            tp={t.passportValidity}
            locale={locale}
            blockedCount={passport.blocked.size}
            expired={passport.expired}
          />
        </div>
      )}

      {items === null ? (
        <p className="mt-6 rounded-[var(--radius-card)] border border-dashed border-ink-200 bg-white/60 px-6 py-12 text-center text-ink-500">
          {t.destinations.error}
        </p>
      ) : (
        <div className="mt-6 grid grid-cols-1 gap-3">
          {groups.map(({ type, items: list }) => (
            <Group
              key={type}
              open={type === 'visa_free'}
              accent={ACCENT[type]}
              title={t.visaType[type]}
              count={plural(locale, v.count, list.length)}
              desc={v.desc[type]}
            >
              {list.length > 0 && (
                <ul className="grid grid-cols-1 gap-x-6 border-t border-ink-100 px-5 py-4 sm:grid-cols-2 lg:grid-cols-3">
                  {list.map((d) => (
                    <CountryLink
                      key={d.code}
                      d={d}
                      locale={locale}
                      badge={
                        passport?.blocked.has(d.code) ? (
                          <BlockedCountryChip
                            tp={t.passportValidity}
                            label={t.passportValidity.blocked}
                          />
                        ) : null
                      }
                    >
                      {d.maxStayDays ? format(v.stay, { count: d.maxStayDays }) : null}
                    </CountryLink>
                  ))}
                </ul>
              )}
            </Group>
          ))}

          {thirdCountry.length > 0 && (
            <Group
              open={false}
              accent="bg-brand-500"
              title={v.third.title}
              count={plural(locale, v.count, thirdCountry.length)}
              desc={v.third.desc}
            >
              <ul className="grid grid-cols-1 gap-x-6 border-t border-ink-100 px-5 py-4 sm:grid-cols-2">
                {thirdCountry.map((d) => (
                  <CountryLink key={d.code} d={d} locale={locale}>
                    {format(v.third.visas, { visas: visaNames(d) })}
                    {d.altEntry?.maxStayDays
                      ? ` · ${format(v.stay, { count: d.altEntry.maxStayDays })}`
                      : ''}
                  </CountryLink>
                ))}
              </ul>
              <p className="border-t border-ink-100 px-5 py-3 text-sm text-ink-500">
                {v.third.rule}
              </p>
            </Group>
          )}
        </div>
      )}

      {/* No source name or date for users (owner decision): data is refreshed automatically. */}
      <p className="mt-5 text-sm text-ink-500">
        {v.source}{' '}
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

      <DocumentsGuide t={t} />
    </section>
  );
}

function Group({
  open,
  accent,
  title,
  count,
  desc,
  children,
}: {
  open: boolean;
  accent: string;
  title: string;
  count: string;
  desc: string;
  children: ReactNode;
}) {
  return (
    <details
      open={open}
      className="group overflow-hidden rounded-[var(--radius-card)] bg-white shadow-soft ring-1 ring-ink-100"
    >
      <summary className="flex cursor-pointer list-none items-center gap-4 px-5 py-4 hover:bg-ink-50/60 [&::-webkit-details-marker]:hidden">
        <span aria-hidden className={`h-10 w-1.5 shrink-0 rounded-full ${accent}`} />
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="text-lg font-semibold">{title}</span>
            <span className="text-sm font-medium text-ink-500">{count}</span>
          </span>
          <span className="mt-0.5 block text-sm text-ink-500">{desc}</span>
        </span>
        <ChevronDown
          aria-hidden
          className="size-5 shrink-0 text-ink-400 transition group-open:rotate-180"
        />
      </summary>
      {children}
    </details>
  );
}

function CountryLink({
  d,
  locale,
  children,
  badge,
}: {
  d: Destination;
  locale: Locale;
  children: ReactNode;
  badge?: ReactNode;
}) {
  return (
    <li>
      <Link
        href={`/${locale}/country/${d.slug}`}
        className="flex min-h-11 items-center gap-3 rounded-xl px-2 py-2 hover:bg-ink-50"
      >
        <span aria-hidden className="text-2xl leading-none">
          {d.flag}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-medium">{d.name}</span>
          {children ? <span className="block text-xs text-ink-500">{children}</span> : null}
        </span>
        {badge}
      </Link>
    </li>
  );
}

/** General documents by kind of entry (A: visa-free, B: on arrival, C: online). */
function DocumentsGuide({ t }: { t: Messages }) {
  const d = t.visaList.docs;
  const blocks = [
    {
      key: 'free',
      title: d.free.title,
      intro: null,
      items: [d.free.a, d.free.b, d.free.c, d.free.d, d.free.e],
    },
    { key: 'voa', title: d.voa.title, intro: d.voa.intro, items: [d.voa.a, d.voa.b, d.voa.c] },
    {
      key: 'online',
      title: d.online.title,
      intro: null,
      items: [d.online.a, d.online.b, d.online.c, d.online.d, d.online.e],
    },
  ];
  return (
    <div id="documents" className="mt-12 scroll-mt-20">
      <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">{d.title}</h2>
      <p className="mt-1.5 max-w-2xl text-ink-500">{d.subtitle}</p>
      <div className="mt-6 grid gap-3 lg:grid-cols-3">
        {blocks.map((b) => (
          <div
            key={b.key}
            className="rounded-[var(--radius-card)] bg-white p-5 shadow-soft ring-1 ring-ink-100"
          >
            <h3 className="flex items-start gap-2 font-semibold">
              <FileText aria-hidden className="mt-0.5 size-5 shrink-0 text-brand-600" />
              {b.title}
            </h3>
            {b.intro && <p className="mt-2 text-sm text-ink-500">{b.intro}</p>}
            <ul className="mt-3 grid list-disc gap-2 pl-5 text-sm text-ink-700">
              {b.items.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </div>
  );
}
