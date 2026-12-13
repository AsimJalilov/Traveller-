import type { Messages } from '@travelapp/i18n';

const TONE: Record<string, string> = {
  draft: 'bg-amber-50 text-amber-800 ring-amber-200',
  signed: 'bg-sky-50 text-sky-800 ring-sky-200',
  needs_contact: 'bg-sky-50 text-sky-800 ring-sky-200',
  submitted: 'bg-brand-50 text-brand-700 ring-brand-200',
  airline_replied: 'bg-brand-50 text-brand-700 ring-brand-200',
  escalated: 'bg-violet-50 text-violet-800 ring-violet-200',
  paid: 'bg-emerald-50 text-emerald-800 ring-emerald-200',
  payout_sent: 'bg-emerald-50 text-emerald-800 ring-emerald-200',
  rejected: 'bg-rose-50 text-rose-700 ring-rose-200',
  withdrawn: 'bg-ink-50 text-ink-600 ring-ink-200',
};

export function ClaimStatusBadge({
  status,
  t,
}: {
  status: string;
  t: Messages['claim']['status'];
}) {
  return (
    <span
      className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ${TONE[status] ?? TONE.withdrawn}`}
    >
      {(t as Record<string, string>)[status] ?? status}
    </span>
  );
}
