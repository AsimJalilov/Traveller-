'use client';

import Link from 'next/link';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { useFormStatus } from 'react-dom';
import { Loader2, MoreHorizontal, Pencil, Trash2 } from 'lucide-react';

export interface DeleteTripLabels {
  delete: string;
  confirmTitle: string;
  confirmText: string;
  cancel: string;
}

function DeleteSubmit({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-rose-600 px-4 text-sm font-semibold text-white hover:bg-rose-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-600 disabled:opacity-70"
    >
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
        className="m-auto w-[calc(100%-2rem)] max-w-md rounded-[1.75rem] bg-white p-0 text-ink-900 shadow-lift backdrop:bg-ink-900/40"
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
              className="inline-flex min-h-11 items-center justify-center rounded-xl px-4 text-sm font-semibold text-ink-700 ring-1 ring-ink-200 hover:bg-ink-50"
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

/** Trip page "⋯" menu: Edit and Delete. Closes on Escape (focus back on the button) and outside click. */
export function TripActionsMenu({
  label,
  editHref,
  editLabel,
  action,
  locale,
  tripId,
  labels,
}: {
  label: string;
  editHref: string;
  editLabel: string;
  action: (form: FormData) => Promise<void>;
  locale: string;
  tripId: string;
  labels: DeleteTripLabels;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (root.current && !root.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const item =
    'flex min-h-11 w-full items-center gap-2 rounded-xl px-3 text-sm focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-brand-600';
  return (
    <DeleteTripDialog
      action={action}
      locale={locale}
      tripId={tripId}
      labels={labels}
      onClose={() => button.current?.focus()}
      trigger={(openDialog) => (
        <div ref={root} className="relative">
          <button
            ref={button}
            type="button"
            aria-label={label}
            aria-expanded={open}
            aria-controls={menuId}
            onClick={() => setOpen((v) => !v)}
            className="grid size-11 place-items-center rounded-full text-ink-700 ring-1 ring-ink-200 hover:bg-ink-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
          >
            <MoreHorizontal className="size-5" aria-hidden />
          </button>
          <div
            id={menuId}
            hidden={!open}
            className="absolute right-0 z-20 mt-2 w-52 rounded-2xl bg-white p-1.5 shadow-lift ring-1 ring-ink-100"
          >
            <Link href={editHref} className={`${item} text-ink-700 hover:bg-ink-50`}>
              <Pencil className="size-4" aria-hidden /> {editLabel}
            </Link>
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                openDialog();
              }}
              className={`${item} font-semibold text-rose-700 hover:bg-rose-50`}
            >
              <Trash2 className="size-4" aria-hidden /> {labels.delete}
            </button>
          </div>
        </div>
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
