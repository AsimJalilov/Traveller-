import { ArrowRight, Briefcase, Plane, RotateCcw } from 'lucide-react';
import type { Offer } from '@travelapp/core/booking';
import { format, formatDate, plural, type Locale, type Messages } from '@travelapp/i18n';

type B = Messages['book'];

const time = (locale: Locale, iso: string) =>
  formatDate(locale, new Date(iso), { hour: '2-digit', minute: '2-digit', timeZone: 'UTC' });
const day = (locale: Locale, iso: string) =>
  formatDate(locale, new Date(iso), {
    day: 'numeric',
    month: 'short',
    weekday: 'short',
    timeZone: 'UTC',
  });

/** Times are shown as the airline gives them (local to each airport). */
export function Itinerary({
  locale,
  t,
  slices,
}: {
  locale: Locale;
  t: B;
  slices: Offer['slices'];
}) {
  return (
    <ol className="space-y-3">
      {slices.map((s, i) => {
        const first = s.segments[0];
        const last = s.segments.at(-1);
        if (!first || !last) return null;
        const stops = s.segments.length - 1;
        return (
          <li key={i} className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
            <span className="w-16 shrink-0 text-xs font-semibold text-ink-500 uppercase">
              {i === 0 ? t.results.outbound : t.results.inbound}
            </span>
            <span className="text-xs text-ink-500">{day(locale, first.departAt)}</span>
            <span className="flex items-center gap-2 font-semibold">
              {`${time(locale, first.departAt)} ${first.from}`}
              <ArrowRight className="size-3.5 text-ink-400" aria-hidden />
              {`${time(locale, last.arriveAt)} ${last.to}`}
            </span>
            <span className="text-ink-600">
              {format(t.results.duration, {
                h: Math.floor(s.durationMinutes / 60),
                m: s.durationMinutes % 60,
              })}
              {' · '}
              {stops === 0
                ? t.results.direct
                : `${plural(locale, t.results.stops, stops)} (${s.segments
                    .slice(0, -1)
                    .map((g) => g.to)
                    .join(', ')})`}
            </span>
            <span className="text-xs text-ink-400">
              {s.segments.map((g) => g.flightNumber).join(' / ')}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

export function OfferFacts({
  t,
  offer,
}: {
  t: B;
  offer: Pick<Offer, 'airline' | 'checkedBag' | 'refundable'>;
}) {
  return (
    <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-600">
      <span className="inline-flex items-center gap-1 font-semibold text-ink-800">
        <Plane className="size-3.5" aria-hidden /> {offer.airline}
      </span>
      <span className="inline-flex items-center gap-1">
        <Briefcase className="size-3.5" aria-hidden />
        {offer.checkedBag ? t.results.bag : t.results.noBag}
      </span>
      {offer.refundable && (
        <span className="inline-flex items-center gap-1 text-emerald-700">
          <RotateCcw className="size-3.5" aria-hidden /> {t.results.refundable}
        </span>
      )}
    </p>
  );
}

export function TestModeBanner({ t }: { t: B }) {
  return (
    <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900 ring-1 ring-amber-200">
      {t.testMode}
    </p>
  );
}
