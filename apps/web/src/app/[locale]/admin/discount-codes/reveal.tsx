'use client';

import { useState, useTransition } from 'react';
import { Eye } from 'lucide-react';
import { adminRevealAction } from './actions';

export function AdminReveal({ id, label }: { id: string; label: string }) {
  const [code, setCode] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return code ? (
    <span className="font-mono tracking-widest break-all text-ink-900 select-all">{code}</span>
  ) : (
    <span className="flex flex-wrap items-center gap-2">
      <span aria-hidden className="font-mono tracking-widest text-ink-500">
        {'••••••'}
      </span>
      <button
        type="button"
        disabled={pending}
        onClick={() => start(async () => setCode(await adminRevealAction(id)))}
        className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-surface px-3 text-sm font-semibold text-ink-700 ring-1 ring-ink-200 hover:bg-ink-50"
      >
        <Eye aria-hidden className="size-4" />
        {label}
      </button>
    </span>
  );
}
