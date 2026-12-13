import type { VisaType } from '@travelapp/core';

const STYLES: Record<VisaType, string> = {
  visa_free: 'bg-visa-free/12 text-emerald-700 ring-visa-free/30',
  visa_on_arrival: 'bg-visa-arrival/12 text-teal-700 ring-visa-arrival/30',
  eta: 'bg-visa-eta/15 text-sky-700 ring-visa-eta/30',
  evisa: 'bg-visa-evisa/15 text-amber-800 ring-visa-evisa/30',
  visa_required: 'bg-visa-required/12 text-rose-700 ring-visa-required/30',
};

const DOTS: Record<VisaType, string> = {
  visa_free: 'bg-visa-free',
  visa_on_arrival: 'bg-visa-arrival',
  eta: 'bg-visa-eta',
  evisa: 'bg-visa-evisa',
  visa_required: 'bg-visa-required',
};

export function VisaBadge({ type, label }: { type: VisaType; label: string }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${STYLES[type]}`}
    >
      <span aria-hidden className={`size-1.5 rounded-full ${DOTS[type]}`} />
      {label}
    </span>
  );
}
