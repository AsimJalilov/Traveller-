'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { Map as MapIcon } from 'lucide-react';
import type { Messages } from '@travelapp/i18n';

type G = Messages['airportGuide'];

/**
 * The route map from the free Google Maps Embed API (directions, public transport). Click to
 * load: until the user taps "Xəritəni göstər" nothing is requested from Google (privacy and page
 * speed). The box keeps a fixed aspect ratio before and after, so nothing shifts. The plain
 * "Google Maps-də yol göstər" link next to it opens Google Maps in a new tab. Nothing from
 * Google is fetched by our server or stored.
 */
export function AirportMap({
  g,
  embedUrl,
  title,
  compact = false,
}: {
  g: G;
  /** `https://www.google.com/maps/embed/v1/directions?…`; null (no key): nothing is rendered. */
  embedUrl: string | null;
  /** The iframe title (screen readers): "Xəritə: {airport} → {centre} (Google Maps)". */
  title: string;
  compact?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const frame = useRef<HTMLIFrameElement>(null);
  const hintId = useId();

  // The button disappears when the map opens: keep keyboard focus on the map.
  useEffect(() => {
    if (open) frame.current?.focus();
  }, [open]);

  if (!embedUrl) return null;
  const box = compact ? 'aspect-video' : 'aspect-[4/3] sm:aspect-video';
  return (
    <figure
      className="m-0"
      data-testid="airport-map"
      data-state={open ? 'map' : 'placeholder'}
      aria-label={g.map.label}
    >
      <div
        className={`relative w-full overflow-hidden rounded-2xl bg-ink-50 ring-1 ring-ink-100 ${box}`}
      >
        {open ? (
          <iframe
            ref={frame}
            src={embedUrl}
            title={title}
            loading="lazy"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
            className="absolute inset-0 size-full border-0"
            data-testid="airport-map-frame"
          />
        ) : (
          <button
            type="button"
            onClick={() => setOpen(true)}
            aria-describedby={hintId}
            className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[radial-gradient(var(--color-ink-200)_1px,transparent_1px)] [background-size:16px_16px] p-4 text-center hover:bg-ink-100/60 focus-visible:outline-2 focus-visible:outline-offset-[-4px] focus-visible:outline-brand-600"
            data-testid="airport-map-show"
          >
            <MapIcon aria-hidden className="size-7 text-brand-600" />
            <span className="inline-flex min-h-11 items-center rounded-full bg-surface px-4 text-sm font-semibold text-brand-700 shadow-soft ring-1 ring-ink-100">
              {g.map.show}
            </span>
            <span id={hintId} className="max-w-xs text-xs text-ink-700">
              {g.map.hint}
            </span>
          </button>
        )}
      </div>
    </figure>
  );
}
