'use client';

import { useId } from 'react';
import { MoreHorizontal, Pause, Play, Trash2 } from 'lucide-react';
import { DeleteTripDialog, type DeleteTripLabels } from '@/components/trips/trip-actions';
import { MenuButton, OverflowMenu } from '@/components/ui/overflow-menu';

/**
 * Alert page "…" menu: Pause / Resume (submits at once) and Delete (destructive, asks first in
 * a dialog). The page's one primary action stays "Təqvimdə bax".
 */
export function AlertActionsMenu({
  label,
  active,
  pauseLabel,
  resumeLabel,
  toggleAction,
  deleteAction,
  locale,
  alertId,
  deleteLabels,
}: {
  label: string;
  active: boolean;
  pauseLabel: string;
  resumeLabel: string;
  toggleAction: (form: FormData) => Promise<void>;
  deleteAction: (form: FormData) => Promise<void>;
  locale: string;
  alertId: string;
  deleteLabels: DeleteTripLabels;
}) {
  const triggerId = useId();
  return (
    <DeleteTripDialog
      action={deleteAction}
      locale={locale}
      tripId={alertId}
      labels={deleteLabels}
      onClose={() => document.getElementById(triggerId)?.focus()}
      trigger={(openDialog) => (
        <OverflowMenu
          label={label}
          triggerId={triggerId}
          trigger={<MoreHorizontal className="size-5" aria-hidden />}
          triggerClassName="grid size-11 place-items-center rounded-full bg-tint-soft text-tint hover:bg-brand-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tint"
        >
          <form action={toggleAction}>
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="id" value={alertId} />
            <input type="hidden" name="active" value={active ? '0' : '1'} />
            <MenuButton type="submit">
              {active ? (
                <Pause aria-hidden className="size-4 text-secondary-label" />
              ) : (
                <Play aria-hidden className="size-4 text-secondary-label" />
              )}
              {active ? pauseLabel : resumeLabel}
            </MenuButton>
          </form>
          <MenuButton onClick={openDialog} className="text-destructive">
            <Trash2 aria-hidden className="size-4" /> {deleteLabels.delete}
          </MenuButton>
        </OverflowMenu>
      )}
    />
  );
}
