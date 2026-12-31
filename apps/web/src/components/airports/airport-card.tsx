import Link from 'next/link';
import {
  AlertTriangle,
  Bus,
  CarTaxiFront,
  ChevronRight,
  Clock,
  ExternalLink,
  Info,
  Map as MapIcon,
  MapPin,
  PlaneLanding,
  PlaneTakeoff,
  Repeat,
  ShieldCheck,
  TrainFront,
  XCircle,
} from 'lucide-react';
import {
  airportDirectionsUrl,
  airportEmbedUrl,
  type AirportCardView,
  type AirportTransportView,
  type TransitLine as Line,
} from '@travelapp/core';
import { format, type Messages } from '@travelapp/i18n';
import { AirportMap } from './airport-map';
import { LiveRoutes } from './live-routes';

type T = Messages['airportGuide'];

const linkCls =
  'inline-flex min-h-11 items-center gap-1 font-semibold text-brand-600 hover:underline';

function External({ href, label, t }: { href: string; label: string; t: T }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={linkCls}>
      <ExternalLink aria-hidden className="size-3.5" />
      {label}
      <span className="sr-only"> {t.newWindow}</span>
    </a>
  );
}

/** Google Maps directions (public transport) from the airport to its city centre, or null. */
export function directionsUrl(t: T, a: Pick<AirportCardView, 'code' | 'name' | 'city'>) {
  return airportDirectionsUrl({
    code: a.code,
    name: a.name,
    city: a.city,
    centre: (city) => format(t.mapsCentre, { city }),
  });
}

/** Embed map URL (free Maps Embed API, same pair as the link), or null without a key / city. */
export function embedUrl(
  t: T,
  a: Pick<AirportCardView, 'code' | 'name' | 'city'>,
  o: { key: string | null; locale: string },
) {
  return airportEmbedUrl({
    key: o.key,
    code: a.code,
    name: a.name,
    city: a.city,
    centre: (city) => format(t.mapsCentre, { city }),
    language: o.locale,
  });
}

/** The click-to-load Google map for an airport; nothing without a key. */
export function AirportMapFor({
  t,
  airport: a,
  mapsKey,
  locale,
  compact,
}: {
  t: T;
  airport: Pick<AirportCardView, 'code' | 'name' | 'city'>;
  mapsKey: string | null;
  locale: string;
  compact?: boolean;
}) {
  const url = embedUrl(t, a, { key: mapsKey, locale });
  if (!url || !a.city) return null;
  return (
    <AirportMap
      g={t}
      embedUrl={url}
      compact={compact}
      title={format(t.map.title, {
        name: `${a.name} ${a.code}`,
        centre: format(t.mapsCentre, { city: a.city }),
      })}
    />
  );
}

/** "Google Maps-də yol göstər": opens Google Maps in a new tab (no key, nothing fetched). */
export function MapsLink({ t, airport }: { t: T; airport: AirportCardView }) {
  const href = directionsUrl(t, airport);
  if (!href) return null;
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={linkCls}
      data-testid="airport-maps-link"
    >
      <MapIcon aria-hidden className="size-3.5" />
      {t.mapsDirections}
      <span className="sr-only"> {t.newWindow}</span>
    </a>
  );
}

/** The safety-critical transit line: identical on the trip page, airport page and in the app. */
export function TransitLine({
  t,
  line,
  officialUrl,
  cityNote,
}: {
  t: T;
  line: Line;
  officialUrl: string | null;
  cityNote?: string | null;
}) {
  const box =
    line.kind === 'airside_ok'
      ? { cls: 'bg-emerald-50 text-emerald-800', Icon: ShieldCheck, word: t.transit.airsideOk }
      : line.kind === 'conditional'
        ? { cls: 'bg-amber-50 text-amber-800', Icon: AlertTriangle, word: t.transit.conditional }
        : line.kind === 'visa_required'
          ? { cls: 'bg-rose-50 text-rose-800', Icon: XCircle, word: t.transit.visaRequired }
          : { cls: 'bg-ink-50 text-ink-700', Icon: Info, word: t.transit.unknown };
  return (
    <div className="space-y-1.5" data-testid="transit-line" data-kind={line.kind}>
      <div className={`rounded-2xl px-4 py-3 text-sm ${box.cls}`}>
        <p className="flex items-start gap-2 font-bold">
          <box.Icon aria-hidden className="mt-0.5 size-4 shrink-0" />
          {box.word}
        </p>
        {line.kind !== 'unknown' ? (
          <div className="mt-1 pl-6">
            {line.conditions && <p className="whitespace-pre-line">{line.conditions}</p>}
            {line.maxHours !== null && <p>{format(t.transit.maxHours, { n: line.maxHours })}</p>}
            {line.sourceUrl ? (
              <External href={line.sourceUrl} label={t.source} t={t} />
            ) : officialUrl ? (
              <External href={officialUrl} label={t.officialSite} t={t} />
            ) : null}
          </div>
        ) : officialUrl ? (
          <div className="pl-6">
            <External href={officialUrl} label={t.officialSite} t={t} />
          </div>
        ) : null}
      </div>
      <p className="text-xs text-ink-500">{t.transit.disclaimer}</p>
      {cityNote && (
        <p className="flex items-start gap-1.5 text-xs text-ink-500">
          <Info aria-hidden className="mt-0.5 size-3.5 shrink-0" />
          {cityNote}
        </p>
      )}
    </div>
  );
}

const KIND_ICON = {
  metro: TrainFront,
  rail: TrainFront,
  bus: Bus,
  shuttle: Bus,
  taxi: CarTaxiFront,
  other: MapPin,
} as const;

export function TransportRow({ t, row, full }: { t: T; row: AirportTransportView; full: boolean }) {
  const Icon = KIND_ICON[row.kind];
  return (
    <li className="flex flex-col gap-2 py-3 min-[360px]:flex-row min-[360px]:items-start min-[360px]:justify-between">
      <div className="flex min-w-0 items-start gap-2.5">
        <Icon aria-hidden className="mt-0.5 size-5 shrink-0 text-ink-500" />
        <div className="min-w-0">
          <p className="font-semibold break-words text-ink-900">
            <span className={full ? 'mr-1.5 text-xs font-medium text-ink-500' : 'sr-only'}>
              {t.kind[row.kind]}
              {full ? '' : ': '}
            </span>
            {row.title}
          </p>
          {full && row.text && (
            <p className="mt-0.5 text-sm whitespace-pre-line text-ink-700">{row.text}</p>
          )}
          {full && row.officialUrl && (
            <External href={row.officialUrl} label={t.officialSite} t={t} />
          )}
        </div>
      </div>
      <div className="shrink-0 pl-7 text-sm min-[360px]:pl-0 min-[360px]:text-right">
        {row.price ? (
          <>
            <p className="flex flex-wrap items-center gap-1.5 min-[360px]:justify-end">
              <span aria-hidden className="font-semibold text-ink-900 tabular-nums">
                {row.price.text}
              </span>
              <span className="sr-only">{format(t.priceSr, { range: row.price.text })}</span>
              <span
                aria-hidden
                className="rounded-full bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-800 ring-1 ring-amber-200 ring-inset"
              >
                {t.approx}
              </span>
            </p>
            {row.price.userText && (
              <p className="text-xs text-ink-500 tabular-nums">
                {format(t.approxUser, { amount: row.price.userText })}
              </p>
            )}
          </>
        ) : (
          <p className="text-xs text-ink-500">{t.noPrice}</p>
        )}
        {row.durationMin !== null && (
          <p className="mt-0.5 inline-flex items-center gap-1 text-xs text-ink-500">
            <Clock aria-hidden className="size-3.5" />
            {format(t.duration, { n: row.durationMin })}
          </p>
        )}
      </div>
    </li>
  );
}

const ROLE_ICON = { departure: PlaneTakeoff, transit: Repeat, arrival: PlaneLanding } as const;

/** One airport: compact on the trip page, full on the airport page. */
export function AirportCard({
  t,
  airport: a,
  variant,
  moreHref,
  headingLevel = 'h3',
  locale,
  mapsEmbedKey = null,
  liveRoutes = false,
}: {
  t: T;
  airport: AirportCardView;
  variant: 'compact' | 'full';
  moreHref?: string;
  headingLevel?: 'h2' | 'h3';
  /** The UI locale: the map language; also needed for live routes. */
  locale?: string;
  /** Browser key for the free Maps Embed API (null: only the directions link). */
  mapsEmbedKey?: string | null;
  /** Live Google routes are enabled (off by default); loaded only when the user asks. */
  liveRoutes?: boolean;
}) {
  const H = headingLevel;
  const RoleIcon = a.role ? ROLE_ICON[a.role] : null;
  const extra = a.transportTotal - a.transport.length;
  const full = variant === 'full';
  return (
    <article
      className="rounded-2xl p-4 ring-1 ring-ink-100 sm:p-5"
      data-testid="airport-card"
      data-code={a.code}
      data-role={a.role ?? ''}
    >
      {a.role && RoleIcon && (
        <span className="inline-flex items-center gap-1 rounded-full bg-ink-50 px-2.5 py-1 text-xs font-semibold text-ink-700">
          <RoleIcon aria-hidden className="size-3.5" />
          {t.role[a.role]}
        </span>
      )}
      <H className="mt-2 text-base font-bold text-balance text-ink-900">
        {a.name} <span className="font-medium text-ink-500 tabular-nums">{a.code}</span>
      </H>
      {a.city && <p className="text-sm text-ink-500">{a.city}</p>}

      {a.role === 'transit' && (
        <div className="mt-3">
          <TransitLine t={t} line={a.transit} officialUrl={a.officialUrl} cityNote={a.cityNote} />
        </div>
      )}

      {a.terminals && (
        <p
          className={`mt-3 text-sm whitespace-pre-line text-ink-700 ${full ? '' : 'line-clamp-2'}`}
        >
          {a.terminals}
        </p>
      )}

      {a.transport.length > 0 && (
        <div className="mt-3">
          <p className="text-sm font-semibold text-ink-700">{t.toCity}</p>
          <ul className="divide-y divide-ink-100">
            {a.transport.map((row, i) => (
              <TransportRow key={i} t={t} row={row} full={full} />
            ))}
          </ul>
        </div>
      )}

      {locale && mapsEmbedKey && a.city && (
        <div className="mt-3">
          <AirportMapFor t={t} airport={a} mapsKey={mapsEmbedKey} locale={locale} compact />
        </div>
      )}

      {locale && liveRoutes && a.city && (
        <div className="mt-3">
          <LiveRoutes
            g={t}
            code={a.code}
            locale={locale}
            direction={a.role === 'departure' ? 'from_city' : 'to_city'}
          />
        </div>
      )}

      {(moreHref || a.officialUrl || directionsUrl(t, a)) && (
        <div className="mt-2 flex flex-wrap items-center gap-x-4 text-sm">
          {moreHref && (
            <Link href={moreHref} className={linkCls}>
              {t.more}
              {extra > 0 && (
                <span className="font-normal">{`(${format(t.moreOptions, { n: extra })})`}</span>
              )}
              <ChevronRight aria-hidden className="size-4" />
            </Link>
          )}
          <MapsLink t={t} airport={a} />
          {a.officialUrl && <External href={a.officialUrl} label={t.officialSite} t={t} />}
        </div>
      )}
    </article>
  );
}
