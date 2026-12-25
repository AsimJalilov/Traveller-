'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { AlertTriangle, BookmarkCheck, BookmarkPlus, Loader2 } from 'lucide-react';
import { format, type Locale } from '@travelapp/i18n';
import { saveTripFromCardAction } from '@/app/[locale]/trips/actions';

export interface SaveTripLabels {
  save: string;
  saved: string;
  signInToSave: string;
  saveError: string;
  limitReached: string;
  limitReachedPremium: string;
  seePremium: string;
  seeTrips: string;
}

/** What a card hands over: destination, dates, travellers, style, partner links and prices. */
export interface SaveTripPayload {
  destinationCode: string;
  startDate: string;
  endDate: string;
  travelers: number;
  style: string;
  originAirport?: string;
  flightUrl?: string | null;
  hotelUrl?: string | null;
  savedPriceCents?: number | null;
  savedHotelCents?: number | null;
  savedCurrency?: string | null;
}

/**
 * "Save trip": saved → opens the trip page; already saved → link to it; limit reached → card
 * with the Premium link; signed out → sign-in link with a return URL.
 */
export function SaveTripButton({
  locale,
  payload,
  labels,
  savedId = null,
  signedIn,
  returnPath,
  className = '',
}: {
  locale: Locale;
  payload: SaveTripPayload;
  labels: SaveTripLabels;
  savedId?: string | null;
  signedIn: boolean;
  /** Where sign-in returns to (path without the locale). */
  returnPath: string;
  className?: string;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [state, setState] = useState<
    { kind: 'idle' } | { kind: 'limit'; n: number; premium: boolean } | { kind: 'error' }
  >({ kind: 'idle' });
  const base =
    'inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-sm font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600';

  if (!signedIn)
    return (
      <Link
        href={`/${locale}/sign-in?next=${encodeURIComponent(`/${locale}${returnPath}`)}`}
        className={`${base} bg-white text-ink-700 ring-1 ring-ink-200 hover:bg-ink-50 ${className}`}
      >
        <BookmarkPlus aria-hidden className="size-4" />
        {labels.signInToSave}
      </Link>
    );

  if (savedId)
    return (
      <Link
        href={`/${locale}/trips/${savedId}`}
        className={`${base} bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200 hover:bg-emerald-100 ${className}`}
      >
        <BookmarkCheck aria-hidden className="size-4" />
        {labels.saved}
      </Link>
    );

  const save = () =>
    start(async () => {
      const r = await saveTripFromCardAction({ ...payload }).catch(() => ({
        status: 'error' as const,
      }));
      if (r.status === 'saved') router.push(`/${locale}/trips/${r.id}`);
      else if (r.status === 'limit') setState({ kind: 'limit', n: r.n, premium: r.premium });
      else if (r.status === 'signed_out')
        router.push(`/${locale}/sign-in?next=${encodeURIComponent(`/${locale}${returnPath}`)}`);
      else setState({ kind: 'error' });
    });

  return (
    <div className={`flex flex-col gap-2 ${className}`}>
      <button
        type="button"
        onClick={save}
        disabled={pending}
        aria-busy={pending}
        className={`${base} bg-white text-brand-700 ring-1 ring-brand-200 hover:bg-brand-50 disabled:opacity-70`}
      >
        {pending ? (
          <Loader2 aria-hidden className="size-4 animate-spin" />
        ) : (
          <BookmarkPlus aria-hidden className="size-4" />
        )}
        {labels.save}
      </button>
      <div aria-live="polite">
        {state.kind === 'limit' && (
          <div className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900 ring-1 ring-amber-200">
            <p className="font-medium">
              {format(state.premium ? labels.limitReachedPremium : labels.limitReached, {
                n: state.n,
              })}
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              {!state.premium && (
                <Link
                  href={`/${locale}/premium`}
                  className="inline-flex min-h-11 items-center rounded-lg bg-brand-600 px-3 font-semibold text-white hover:bg-brand-700"
                >
                  {labels.seePremium}
                </Link>
              )}
              <Link
                href={`/${locale}/trips`}
                className="inline-flex min-h-11 items-center rounded-lg bg-white px-3 font-semibold text-ink-700 ring-1 ring-ink-200 hover:bg-ink-50"
              >
                {labels.seeTrips}
              </Link>
            </div>
          </div>
        )}
        {state.kind === 'error' && (
          <p role="alert" className="flex items-start gap-1.5 text-sm font-medium text-rose-700">
            <AlertTriangle aria-hidden className="mt-0.5 size-4 shrink-0" />
            {labels.saveError}
          </p>
        )}
      </div>
    </div>
  );
}
