'use client';

import { useRouter } from 'next/navigation';
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  useTransition,
  type ReactNode,
} from 'react';
import { CheckCircle2, AlertTriangle, Loader2, X } from 'lucide-react';
import type { Messages } from '@travelapp/i18n';
import type { ExpenseActionResult } from '@/app/[locale]/expenses/actions';

export type ExpenseT = Messages['expenses'];

export const btn = {
  primary:
    'inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-brand-600 px-4 text-sm font-semibold text-on-fill hover:bg-brand-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 disabled:opacity-60',
  secondary:
    'inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-surface px-4 text-sm font-semibold text-ink-700 ring-1 ring-ink-200 hover:bg-ink-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 disabled:opacity-60',
  danger:
    'inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-rose-600 px-4 text-sm font-semibold text-on-fill hover:bg-rose-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-600 disabled:opacity-60',
  ghost:
    'inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl px-3 text-sm font-semibold text-brand-700 hover:bg-brand-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 disabled:opacity-60',
};

export const input =
  'mt-1.5 block min-h-11 w-full rounded-xl border-0 bg-surface px-3 text-base text-ink-900 ring-1 ring-ink-200 focus:ring-2 focus:ring-brand-600 focus:outline-none';

/** Runs a server action, shows its error, refreshes the page on success. */
export function useExpenseAction() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const run = useCallback(
    (
      fn: () => Promise<ExpenseActionResult>,
      okText?: string | ((r: Extract<ExpenseActionResult, { ok: true }>) => string),
      after?: () => void,
    ) =>
      start(async () => {
        setError(null);
        const r = await fn();
        if (!r.ok) {
          setError(r.message);
          return;
        }
        if (okText) setToast(typeof okText === 'string' ? okText : okText(r));
        after?.();
        router.refresh();
      }),
    [router],
  );
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(t);
  }, [toast]);
  return { run, pending, error, setError, toast, setToast };
}

export function ErrorText({ text }: { text: string | null }) {
  if (!text) return null;
  return (
    <p role="alert" className="mt-2 flex items-start gap-1.5 text-sm font-medium text-rose-700">
      <AlertTriangle aria-hidden className="mt-0.5 size-4 shrink-0" />
      {text}
    </p>
  );
}

export function ToastText({ text }: { text: string | null }) {
  return (
    <div aria-live="polite" className="contents">
      {text && (
        <p className="fixed inset-x-4 bottom-24 z-50 mx-auto flex max-w-md items-center gap-2 rounded-xl bg-ink-900 px-4 py-3 text-sm font-medium text-on-fill shadow-lift sm:bottom-8">
          <CheckCircle2 aria-hidden className="size-4 shrink-0 text-emerald-300" />
          {text}
        </p>
      )}
    </div>
  );
}

export function Spinner({ on }: { on: boolean }) {
  return on ? <Loader2 aria-hidden className="size-4 animate-spin" /> : null;
}

/** Modal `<dialog>` (focus trapped, Escape closes); bottom sheet on phones. */
export function Sheet({
  open,
  onClose,
  title,
  closeLabel,
  children,
  wide = false,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  closeLabel: string;
  children: ReactNode;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) {
      d.showModal();
      // showModal() focuses the first focusable element (the close button); move focus to
      // the field marked data-autofocus (the amount) so typing can start at once.
      d.querySelector<HTMLElement>('[data-autofocus]')?.focus();
    }
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) e.currentTarget.close();
      }}
      className={`mx-auto mb-0 mt-auto max-h-[92dvh] w-full rounded-t-[1.75rem] bg-surface p-0 text-ink-900 shadow-lift backdrop:bg-scrim sm:m-auto sm:rounded-group ${wide ? 'sm:max-w-xl' : 'sm:max-w-md'}`}
    >
      {open && (
        <div className="p-5 sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <h2 id={titleId} className="text-lg font-bold">
              {title}
            </h2>
            <button
              type="button"
              onClick={() => ref.current?.close()}
              aria-label={closeLabel}
              className="-mr-2 -mt-2 grid size-11 place-items-center rounded-full text-ink-500 hover:bg-ink-50"
            >
              <X aria-hidden className="size-5" />
            </button>
          </div>
          <div className="mt-4">{children}</div>
        </div>
      )}
    </dialog>
  );
}

/** Confirm dialog for destructive or important steps. */
export function Confirm({
  open,
  onClose,
  title,
  text,
  confirmLabel,
  cancelLabel,
  onConfirm,
  pending,
  danger = false,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  text: string;
  confirmLabel: string;
  cancelLabel: string;
  onConfirm: () => void;
  pending: boolean;
  danger?: boolean;
}) {
  return (
    <Sheet open={open} onClose={onClose} title={title} closeLabel={cancelLabel}>
      <p className="text-sm text-ink-700">{text}</p>
      <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button type="button" className={btn.secondary} onClick={onClose} autoFocus>
          {cancelLabel}
        </button>
        <button
          type="button"
          className={danger ? btn.danger : btn.primary}
          disabled={pending}
          onClick={onConfirm}
        >
          <Spinner on={pending} />
          {confirmLabel}
        </button>
      </div>
    </Sheet>
  );
}

export async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}
