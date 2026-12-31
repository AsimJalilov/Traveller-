'use client';

import { useId } from 'react';
import { Check, MoreHorizontal, Trash2 } from 'lucide-react';
import { format } from '@travelapp/i18n';
import { DeleteTripDialog } from '@/components/trips/trip-actions';
import { MenuButton, OverflowMenu } from '@/components/ui/overflow-menu';
import { removeFlightAction, setFlightThresholdAction } from '@/app/[locale]/trips/flight-actions';

/** "…" on a flight card: delay threshold 15 / 30 / 60 (radio items) and remove (confirmed). */
export function FlightMenu({
  flightId,
  locale,
  back,
  current,
  thresholds,
  labels,
}: {
  flightId: string;
  locale: string;
  back: string;
  current: number;
  thresholds: readonly number[];
  labels: {
    menu: string;
    threshold: string;
    option: string;
    remove: string;
    confirmTitle: string;
    confirmText: string;
    cancel: string;
  };
}) {
  const triggerId = useId();
  return (
    <DeleteTripDialog
      action={async (form) => {
        form.set('back', back);
        await removeFlightAction(form);
      }}
      locale={locale}
      tripId={flightId}
      labels={{
        delete: labels.remove,
        confirmTitle: labels.confirmTitle,
        confirmText: labels.confirmText,
        cancel: labels.cancel,
      }}
      onClose={() => document.getElementById(triggerId)?.focus()}
      trigger={(openDialog) => (
        <OverflowMenu
          label={labels.menu}
          triggerId={triggerId}
          side="top"
          trigger={<MoreHorizontal className="size-5" aria-hidden />}
          triggerClassName="grid size-11 shrink-0 place-items-center rounded-full text-tint hover:bg-tint-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tint"
          header={labels.threshold}
        >
          {thresholds.map((n) => (
            <form key={n} action={setFlightThresholdAction}>
              <input type="hidden" name="locale" value={locale} />
              <input type="hidden" name="id" value={flightId} />
              <input type="hidden" name="back" value={back} />
              <input type="hidden" name="delayThreshold" value={n} />
              <MenuButton type="submit" role="menuitemradio" aria-checked={n === current}>
                <Check
                  aria-hidden
                  className={`size-4 ${n === current ? 'text-tint' : 'invisible'}`}
                />
                {format(labels.option, { minutes: n })}
              </MenuButton>
            </form>
          ))}
          <MenuButton onClick={openDialog} className="text-destructive">
            <Trash2 className="size-4" aria-hidden /> {labels.remove}
          </MenuButton>
        </OverflowMenu>
      )}
    />
  );
}
