'use client';

import { useEffect, useId, useRef, type ReactNode } from 'react';
import { useFormStatus } from 'react-dom';
import { BellRing, Loader2, MoreHorizontal, Pencil, Trash2 } from 'lucide-react';
import { buttonClass } from '@/components/ui/button';
import { MenuButton, MenuLink, OverflowMenu } from '@/components/ui/overflow-menu';
import { OpenRemindersButton } from './trip-controls';

export interface DeleteTripLabels {
  delete: string;
  confirmTitle: string;
  confirmText: string;
  cancel: string;
}

function DeleteSubmit({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className={buttonClass({ variant: 'destructive' })}>
      {pending ? (
        <Loader2 aria-hidden className="size-4 animate-spin" />
      ) : (
        <Trash2 aria-hidden className="size-4" />
      )}
      {label}
    </button>
  );
}

/**
 * "Delete trip" with an accessible confirm dialog (native modal `<dialog>`: focus stays inside,
 * Escape cancels). `trigger` renders the opener; `onClose` gets focus back where it belongs.
 */
export function DeleteTripDialog({
  action,
  locale,
  tripId,
  labels,
  trigger,
  onClose,
}: {
  action: (form: FormData) => Promise<void>;
  locale: string;
  tripId: string;
  labels: DeleteTripLabels;
  trigger: (open: () => void) => ReactNode;
  onClose?: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const textId = useId();
  const dialogId = useId();
  return (
    <>
      {trigger(() => (document.getElementById(dialogId) as HTMLDialogElement | null)?.showModal())}
      <dialog
        id={dialogId}
        ref={ref}
        onClose={onClose}
        aria-labelledby={titleId}
        aria-describedby={textId}
        onClick={(e) => {
          // A click on the backdrop (the dialog element itself) cancels.
          if (e.target === e.currentTarget) e.currentTarget.close();
        }}
        className="m-auto w-[calc(100%-2rem)] max-w-md rounded-[1.25rem] bg-surface p-0 text-label shadow-lift backdrop:bg-ink-900/40"
      >
        <div className="p-6">
          <h2 id={titleId} className="text-lg font-bold">
            {labels.confirmTitle}
          </h2>
          <p id={textId} className="mt-2 text-sm text-ink-700">
            {labels.confirmText}
          </p>
          <form
            action={action}
            className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end"
          >
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="id" value={tripId} />
            <button
              type="button"
              autoFocus
              onClick={() => ref.current?.close()}
              className={buttonClass({ variant: 'plain' })}
            >
              {labels.cancel}
            </button>
            <DeleteSubmit label={labels.delete} />
          </form>
        </div>
      </dialog>
    </>
  );
}

/**
 * Trip page "…" menu (HIG menus): Edit, Reminders (sheet) and Delete (confirm dialog). The
 * delete item is destructive; focus returns to the "…" button when the dialog closes.
 */
export function TripActionsMenu({
  label,
  editHref,
  editLabel,
  remindersLabel,
  action,
  locale,
  tripId,
  labels,
}: {
  label: string;
  editHref: string;
  editLabel: string;
  remindersLabel: string;
  action: (form: FormData) => Promise<void>;
  locale: string;
  tripId: string;
  labels: DeleteTripLabels;
}) {
  const triggerId = useId();
  return (
    <DeleteTripDialog
      action={action}
      locale={locale}
      tripId={tripId}
      labels={labels}
      onClose={() => document.getElementById(triggerId)?.focus()}
      trigger={(openDialog) => (
        <OverflowMenu
          label={label}
          triggerId={triggerId}
          trigger={<MoreHorizontal className="size-5" aria-hidden />}
          triggerClassName="grid size-11 place-items-center rounded-full bg-tint-soft text-tint hover:bg-brand-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tint"
        >
          <MenuLink href={editHref}>
            <Pencil className="size-4 text-secondary-label" aria-hidden /> {editLabel}
          </MenuLink>
          <OpenRemindersButton
            role="menuitem"
            className="flex min-h-11 w-full items-center gap-2.5 rounded-[0.5rem] px-3 text-left text-body text-label hover:bg-ink-50 focus-visible:bg-ink-50 focus-visible:outline-none"
          >
            <BellRing className="size-4 text-secondary-label" aria-hidden /> {remindersLabel}
          </OpenRemindersButton>
          <MenuButton onClick={openDialog} className="text-destructive">
            <Trash2 className="size-4" aria-hidden /> {labels.delete}
          </MenuButton>
        </OverflowMenu>
      )}
    />
  );
}

/** Moves focus to `#id` once (e.g. the list heading after a trip was deleted). */
export function FocusOnMount({ id }: { id: string }) {
  useEffect(() => {
    document.getElementById(id)?.focus();
  }, [id]);
  return null;
}

/** Stand-alone "Delete trip" button with the same confirm dialog (edit page). */
export function DeleteTripButton({
  action,
  locale,
  tripId,
  labels,
}: {
  action: (form: FormData) => Promise<void>;
  locale: string;
  tripId: string;
  labels: DeleteTripLabels;
}) {
  const button = useRef<HTMLButtonElement>(null);
  return (
    <DeleteTripDialog
      action={action}
      locale={locale}
      tripId={tripId}
      labels={labels}
      onClose={() => button.current?.focus()}
      trigger={(open) => (
        <button
          ref={button}
          type="button"
          onClick={open}
          className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl px-4 text-sm font-semibold text-rose-700 ring-1 ring-rose-200 hover:bg-rose-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-600"
        >
          <Trash2 className="size-4" aria-hidden /> {labels.delete}
        </button>
      )}
    />
  );
}
