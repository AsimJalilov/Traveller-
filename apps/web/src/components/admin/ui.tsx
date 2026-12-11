import Link from 'next/link';
import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import type { Messages } from '@travelapp/i18n';

export const inputCls =
  'mt-1.5 block w-full rounded-xl border-0 bg-white px-3.5 py-2.5 text-sm ring-1 ring-ink-200 transition placeholder:text-ink-400 focus:ring-2 focus:ring-brand-500 focus:outline-none aria-[invalid=true]:ring-rose-400';

export function PageTitle({ title, action }: { title: string; action?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
      {action}
    </div>
  );
}

export function PrimaryLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      className="inline-flex items-center gap-2 rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-700"
    >
      {children}
    </Link>
  );
}

export function FreshnessPill({ stale, t }: { stale: boolean; t: Messages['admin']['status'] }) {
  return stale ? (
    <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-700 ring-1 ring-amber-200">
      <AlertTriangle className="size-3" aria-hidden />
      {t.stale}
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200">
      <CheckCircle2 className="size-3" aria-hidden />
      {t.fresh}
    </span>
  );
}

export function Toast({ kind, t }: { kind: string | undefined; t: Messages['admin']['toast'] }) {
  if (!kind || !(kind in t)) return null;
  return (
    <p
      role="status"
      className="mb-5 flex items-center gap-2 rounded-xl bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800 ring-1 ring-emerald-200"
    >
      <CheckCircle2 className="size-4" aria-hidden />
      {t[kind as keyof typeof t]}
    </p>
  );
}

export function Field({
  label,
  hint,
  error,
  children,
  className = '',
}: {
  label: string;
  hint?: string;
  error?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <label className={`block text-sm font-medium text-ink-700 ${className}`}>
      {label}
      {children}
      {(error || hint) && (
        <span
          className={`mt-1 block text-xs font-normal ${error ? 'text-rose-600' : 'text-ink-500'}`}
        >
          {error ?? hint}
        </span>
      )}
    </label>
  );
}
