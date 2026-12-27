'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import {
  CalendarX,
  CheckCircle,
  Clock,
  EyeOff,
  Ticket,
  Undo2,
  XCircle,
  type LucideIcon,
} from 'lucide-react';
import { withdrawCodeAction } from '@/app/[locale]/discount-codes/actions';
import { Confirm, ErrorText, btn } from '@/components/expenses/expense-ui';
import type { DcT } from './code-card';

const PILLS: Record<string, { icon: LucideIcon; cls: string }> = {
  pending: { icon: Clock, cls: 'bg-amber-50 text-amber-900 ring-amber-200' },
  published: { icon: CheckCircle, cls: 'bg-emerald-50 text-emerald-800 ring-emerald-200' },
  rejected: { icon: XCircle, cls: 'bg-rose-50 text-rose-800 ring-rose-200' },
  hidden: { icon: EyeOff, cls: 'bg-ink-100 text-ink-700 ring-ink-200' },
  withdrawn: { icon: Undo2, cls: 'bg-ink-100 text-ink-700 ring-ink-200' },
  expired: { icon: CalendarX, cls: 'bg-ink-100 text-ink-700 ring-ink-200' },
  claimed: { icon: Ticket, cls: 'bg-amber-50 text-amber-900 ring-amber-200' },
};

/** Status as icon + word, with the reason in words for rejected / hidden / pending. */
export function StatusPill({ t, status }: { t: DcT; status: string }) {
  const p = PILLS[status] ?? PILLS.pending;
  if (!p) return null;
  const Icon = p.icon;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ${p.cls}`}
    >
      <Icon aria-hidden className="size-3.5" />
      {(t.status as Record<string, string>)[status] ?? status}
    </span>
  );
}

/** "Geri götür" (danger text button) with a confirm dialog. */
export function WithdrawButton({ t, id, after }: { t: DcT; id: string; after: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`${btn.ghost} text-rose-700 hover:bg-rose-50`}
      >
        <Undo2 aria-hidden className="size-4" />
        {t.withdraw}
      </button>
      <Confirm
        open={open}
        onClose={() => setOpen(false)}
        title={t.withdrawTitle}
        text={t.withdrawConfirm}
        confirmLabel={t.withdraw}
        cancelLabel={t.form.cancel}
        danger
        pending={pending}
        onConfirm={() =>
          start(async () => {
            const r = await withdrawCodeAction(id);
            if (!r.ok) {
              setError(t.errors.actionError);
              setOpen(false);
              return;
            }
            setOpen(false);
            router.push(after);
            router.refresh();
          })
        }
      />
      <ErrorText text={error} />
    </>
  );
}
