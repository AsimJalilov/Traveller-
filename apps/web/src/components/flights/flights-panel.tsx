import Link from 'next/link';
import type { Messages } from '@travelapp/i18n';
import type { TripFlightsView } from '@/lib/flight-alerts';
import { AddFlightForm } from './add-flight-form';
import { BookingChangeCard, FlightCard } from './flight-card';

/** Trip page "Uçuş statusu" row content: booking changes, flight cards, add form, disclaimer. */
export function TripFlightsPanel({
  v,
  t,
  locale,
  tripId,
  defaultDate,
  hasChannel,
  channelsHref,
}: {
  v: TripFlightsView;
  t: Messages['flightAlerts'];
  locale: string;
  tripId: string;
  defaultDate: string;
  hasChannel: boolean;
  channelsHref: string;
}) {
  const back = `/${locale}/trips/${tripId}`;
  return (
    <div className="flex flex-col gap-3" data-testid="flight-panel">
      {v.changes.map((c) => (
        <BookingChangeCard key={c.id} c={c} t={t} showBookingLink />
      ))}
      {v.flights.length === 0 ? (
        <p className="text-subhead text-secondary-label">{t.intro}</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {v.flights.map((f) => (
            <FlightCard
              key={f.id}
              f={f}
              t={t}
              locale={locale}
              back={back}
              thresholds={v.thresholds}
            />
          ))}
        </ul>
      )}
      <div>
        <AddFlightForm
          t={t}
          locale={locale}
          tripId={tripId}
          window={v.window}
          thresholds={v.thresholds}
          defaultThreshold={v.defaultThreshold}
          defaultDate={defaultDate}
          full={v.count >= v.limit}
          limit={v.limit}
          startOpen={false}
        />
      </div>
      <p className="text-footnote text-secondary-label">
        {t.disclaimer}{' '}
        {hasChannel ? (
          t.channels
        ) : (
          <Link href={channelsHref} className="font-semibold text-tint hover:underline">
            {t.noChannel}
          </Link>
        )}
      </p>
    </div>
  );
}
