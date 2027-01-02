'use client';
import { useId, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Check, ChevronDown, Loader2 } from 'lucide-react';
import { buttonClass } from '@/components/ui/button';
import { Stepper } from '@/components/stepper';
import { AirportField } from '@/components/airport-field';

export interface ControlsLabels {
  nights: string;
  travellers: string;
  less: string;
  more: string;
  style: string;
  origin: string;
  apply: string;
  updating: string;
  originError: string | null;
  /** "Dəyiş" on the summary line. */
  change: string;
}

export interface ControlsState {
  basePath: string;
  to: string;
  origin: string;
  nights: number;
  travellers: number;
  style: string;
  view: string | null;
  nightsOptions: { n: number; label: string }[];
  styleOptions: { value: string; label: string }[];
  maxTravellers: number;
}

/**
 * Nights / travellers / style / origin. A change updates the URL (shareable, back works) and the
 * page reloads the outlook; the old content stays dimmed with `aria-busy` until it arrives.
 */
export function BestTimeShell({
  labels: l,
  state,
  summary,
  lead,
  children,
}: {
  labels: ControlsLabels;
  state: ControlsState;
  /** One line with the current choices ("GYD → TBS · 7 gecə · 1 nəfər · Qənaətcil"). */
  summary: string;
  /** The answer, shown above the summary line (dims with the rest while updating). */
  lead?: React.ReactNode;
  children: React.ReactNode;
}) {
  const id = useId();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [travellers, setTravellers] = useState(state.travellers);
  const [origin, setOrigin] = useState(state.origin);

  const go = (over: Partial<Pick<ControlsState, 'origin' | 'nights' | 'travellers' | 'style'>>) => {
    const next = { ...state, ...over };
    const q = new URLSearchParams({
      to: next.to,
      from: next.origin,
      nights: String(next.nights),
      travellers: String(next.travellers),
      style: next.style,
    });
    if (state.view) q.set('view', state.view);
    start(() => router.push(`${state.basePath}?${q}`, { scroll: false }));
  };

  const chip = (selected: boolean) =>
    `inline-flex min-h-11 items-center gap-1.5 rounded-pill px-3.5 text-subhead font-semibold ring-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tint ${
      selected
        ? 'bg-tint-soft text-brand-700 ring-brand-200'
        : 'bg-surface text-ink-700 ring-ink-200 hover:bg-ink-50'
    }`;

  return (
    <>
      {lead ? (
        <div
          aria-busy={pending}
          className={`mt-6 ${pending ? 'opacity-60 transition-opacity' : ''}`}
        >
          {lead}
        </div>
      ) : null}
      {/* Answer first: the choices are one summary line; "Dəyiş" opens them (HIG progressive
          disclosure). Open while updating or after a bad origin so the state stays visible. */}
      <details
        open={!!l.originError || undefined}
        className="group/disclosure mt-4 overflow-hidden rounded-group bg-surface ring-1 ring-separator"
      >
        <summary className="flex min-h-11 cursor-pointer list-none items-center gap-3 px-4 py-2.5 hover:bg-ink-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-tint [&::-webkit-details-marker]:hidden">
          <span className="min-w-0 flex-1 text-subhead text-label">{summary}</span>
          {pending ? (
            <Loader2
              aria-hidden
              className="size-4 shrink-0 animate-spin text-ink-500 motion-reduce:animate-none"
            />
          ) : null}
          <span className="shrink-0 text-body font-semibold text-tint">{l.change}</span>
          <ChevronDown
            aria-hidden
            className="size-5 shrink-0 text-ink-500 transition-transform group-open/disclosure:rotate-180"
          />
        </summary>
        <div className="flex flex-wrap items-end gap-x-6 gap-y-4 border-t border-separator p-4 sm:p-5">
          <div role="radiogroup" aria-labelledby={`${id}-n`} className="min-w-0">
            <span id={`${id}-n`} className="block text-sm font-semibold text-ink-700">
              {l.nights}
            </span>
            <div className="mt-1.5 flex flex-wrap gap-2">
              {state.nightsOptions.map((o) => (
                <button
                  key={o.n}
                  type="button"
                  role="radio"
                  aria-checked={o.n === state.nights}
                  disabled={pending}
                  onClick={() => o.n !== state.nights && go({ nights: o.n })}
                  className={chip(o.n === state.nights)}
                >
                  {o.n === state.nights && <Check aria-hidden className="size-4" />}
                  {o.label}
                </button>
              ))}
            </div>
          </div>
          <div className="w-44">
            <Stepper
              label={l.travellers}
              value={travellers}
              min={1}
              max={state.maxTravellers}
              decreaseLabel={l.less}
              increaseLabel={l.more}
              onChange={(v) => {
                setTravellers(v);
                go({ travellers: v });
              }}
            />
          </div>
          <div role="radiogroup" aria-labelledby={`${id}-s`}>
            <span id={`${id}-s`} className="block text-sm font-semibold text-ink-700">
              {l.style}
            </span>
            <div className="mt-1.5 flex flex-wrap gap-2">
              {state.styleOptions.map((o) => (
                <button
                  key={o.value}
                  type="button"
                  role="radio"
                  aria-checked={o.value === state.style}
                  disabled={pending}
                  onClick={() => o.value !== state.style && go({ style: o.value })}
                  className={chip(o.value === state.style)}
                >
                  {o.value === state.style && <Check aria-hidden className="size-4" />}
                  {o.label}
                </button>
              ))}
            </div>
          </div>
          <form
            className="flex items-end gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              go({ origin: origin.trim().toUpperCase() });
            }}
          >
            <label className="block">
              <span className="block text-sm font-semibold text-ink-700">{l.origin}</span>
              <div className="mt-1.5 w-64 max-w-full">
                <AirportField
                  name="origin"
                  defaultCode={origin}
                  onCodeChange={setOrigin}
                  ariaLabel={l.origin}
                  ariaInvalid={!!l.originError}
                  ariaDescribedBy={l.originError ? `${id}-oe` : undefined}
                  inputClassName="input"
                />
              </div>
            </label>
            <button type="submit" disabled={pending} className={buttonClass({ variant: 'tinted' })}>
              {l.apply}
            </button>
          </form>
          {pending && (
            <span
              role="status"
              className="inline-flex min-h-11 items-center gap-2 text-sm text-ink-700"
            >
              <Loader2 aria-hidden className="size-4 animate-spin motion-reduce:animate-none" />
              {l.updating}
            </span>
          )}
          {l.originError && (
            <p id={`${id}-oe`} className="basis-full text-sm text-rose-700">
              {l.originError}
            </p>
          )}
        </div>
      </details>
      <div aria-busy={pending} className={pending ? 'opacity-60 transition-opacity' : ''}>
        {children}
      </div>
    </>
  );
}
