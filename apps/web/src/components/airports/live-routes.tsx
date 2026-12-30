'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  Bus,
  CarTaxiFront,
  Footprints,
  Map as MapIcon,
  MapPin,
  Radio,
  Ship,
  TrainFront,
  TramFront,
} from 'lucide-react';
import { format, type Messages } from '@travelapp/i18n';
import type { LiveRouteOption, LiveTransitLine } from '@travelapp/core';

type G = Messages['airportGuide'];

type View =
  | { state: 'idle' | 'loading' | 'error' | 'hidden' }
  | {
      state: 'ok' | 'empty';
      source: 'google' | 'mock';
      options: LiveRouteOption[];
      drive: { durationMin: number; distanceKm: number | null } | null;
      mapsUrl: string | null;
    };

const ICON = {
  bus: Bus,
  metro: TrainFront,
  rail: TrainFront,
  tram: TramFront,
  ferry: Ship,
  other: MapPin,
} as const;

const linkCls =
  'inline-flex min-h-11 items-center gap-1 font-semibold text-brand-600 hover:underline';

function Line({ t, line }: { t: G['live']; line: LiveTransitLine }) {
  const Icon = ICON[line.kind];
  const label = [line.vehicleName ?? t.vehicle[line.kind], line.shortName ?? line.name]
    .filter(Boolean)
    .join(' ');
  return (
    <li className="flex items-start gap-2.5 py-2" data-testid="live-route-line">
      <Icon aria-hidden className="mt-0.5 size-5 shrink-0 text-ink-500" />
      <div className="min-w-0 text-sm">
        <p className="flex flex-wrap items-center gap-1.5 font-semibold text-ink-900">
          {line.color && (
            <span
              aria-hidden
              className="inline-block size-3 rounded-full ring-1 ring-ink-200"
              style={{ backgroundColor: line.color }}
            />
          )}
          <span className="break-words">{label}</span>
        </p>
        {(line.departureStop || line.arrivalStop) && (
          <p className="break-words text-ink-700">
            {[line.departureStop, line.arrivalStop].filter(Boolean).join(' → ')}
          </p>
        )}
        <p className="flex flex-wrap gap-x-3 text-xs text-ink-500">
          {line.departureTime && line.arrivalTime && (
            <span className="tabular-nums">
              {format(t.times, { from: line.departureTime, to: line.arrivalTime })}
            </span>
          )}
          {line.headsign && <span>{format(t.towards, { headsign: line.headsign })}</span>}
          {line.stopCount !== null && <span>{format(t.stops, { n: line.stopCount })}</span>}
        </p>
      </div>
    </li>
  );
}

/**
 * "Canlı marşrutlar (Google)": loads `/api/v1/airports/{code}/routes` on view (`auto`) or when
 * the user asks (trip cards). Hidden when the service is off, capped or rate-limited.
 */
export function LiveRoutes({
  g,
  code,
  locale,
  direction = 'to_city',
  auto = false,
}: {
  g: G;
  code: string;
  locale: string;
  direction?: 'to_city' | 'from_city';
  auto?: boolean;
}) {
  const t = g.live;
  const [view, setView] = useState<View>({ state: auto ? 'loading' : 'idle' });

  const fetchView = useCallback(async (): Promise<View> => {
    try {
      const q = new URLSearchParams({ locale, dir: direction });
      const res = await fetch(`/api/v1/airports/${encodeURIComponent(code)}/routes?${q}`);
      if (res.status === 429 || res.status === 404) return { state: 'hidden' };
      if (!res.ok) return { state: 'error' };
      const data = (await res.json()) as
        | { status: 'unavailable' }
        | (Omit<Extract<View, { state: 'ok' | 'empty' }>, 'state'> & { status: 'ok' | 'empty' });
      if (data.status === 'unavailable') return { state: 'hidden' };
      return {
        state: data.status,
        source: data.source,
        options: data.options,
        drive: data.drive,
        mapsUrl: data.mapsUrl,
      };
    } catch {
      return { state: 'error' };
    }
  }, [code, locale, direction]);

  const load = useCallback(() => {
    setView({ state: 'loading' });
    void fetchView().then(setView);
  }, [fetchView]);

  useEffect(() => {
    if (!auto) return;
    let live = true;
    void fetchView().then((v) => {
      if (live) setView(v);
    });
    return () => {
      live = false;
    };
  }, [auto, fetchView]);

  if (view.state === 'hidden') return null;

  const heading = (
    <p className="flex items-center gap-2 text-sm font-semibold text-ink-700">
      <Radio aria-hidden className="size-4 text-brand-600" />
      {t.title}
      <span className="font-normal text-ink-500">
        {'· '}
        {direction === 'to_city' ? t.toCity : t.fromCity}
      </span>
    </p>
  );

  if (view.state === 'idle')
    return (
      <div data-testid="live-routes" data-state="idle">
        <button
          type="button"
          onClick={load}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-sm font-semibold text-brand-600 ring-1 ring-brand-200 hover:bg-brand-50"
        >
          <Radio aria-hidden className="size-4" />
          {t.show}
        </button>
      </div>
    );

  return (
    <section
      className="space-y-2 rounded-2xl bg-ink-50/60 p-3 sm:p-4"
      data-testid="live-routes"
      data-state={view.state}
      aria-busy={view.state === 'loading'}
    >
      {heading}
      <div aria-live="polite">
        {view.state === 'loading' && <p className="text-sm text-ink-500">{t.loading}</p>}
        {view.state === 'error' && (
          <div className="flex flex-wrap items-center gap-3 text-sm text-ink-700">
            <p>{t.error}</p>
            <button
              type="button"
              onClick={load}
              className="min-h-11 rounded-xl bg-brand-600 px-4 text-sm font-semibold text-on-fill hover:bg-brand-700"
            >
              {t.retry}
            </button>
          </div>
        )}
        {view.state === 'empty' && <p className="text-sm text-ink-700">{t.empty}</p>}
        {view.state === 'ok' && (
          <div className="space-y-3">
            {view.options.length === 0 && <p className="text-sm text-ink-700">{t.empty}</p>}
            <ol className="space-y-3">
              {view.options.map((o, i) => (
                <li
                  key={i}
                  className="rounded-xl bg-surface p-3 ring-1 ring-ink-100"
                  data-testid="live-route-option"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-bold text-ink-900">
                      {format(t.option, { n: i + 1 })}
                      <span className="ml-2 tabular-nums">
                        {format(t.total, { n: o.durationMin })}
                      </span>
                    </p>
                    <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-800 ring-1 ring-emerald-200 ring-inset">
                      {view.source === 'mock' ? t.mock : t.live}
                    </span>
                  </div>
                  <ul className="divide-y divide-ink-100">
                    {o.lines.map((l, j) => (
                      <Line key={j} t={t} line={l} />
                    ))}
                  </ul>
                  <p className="flex flex-wrap gap-x-4 text-xs text-ink-500">
                    {o.walkMin > 0 && (
                      <span className="inline-flex items-center gap-1">
                        <Footprints aria-hidden className="size-3.5" />
                        {format(t.walk, { n: o.walkMin })}
                      </span>
                    )}
                    <span>{o.fare ? format(t.fare, { fare: o.fare.text }) : t.noFare}</span>
                  </p>
                </li>
              ))}
            </ol>
            {view.drive && (
              <p className="flex items-center gap-2 text-sm text-ink-700" data-testid="live-drive">
                <CarTaxiFront aria-hidden className="size-5 text-ink-500" />
                {view.drive.distanceKm !== null
                  ? format(t.driveKm, { n: view.drive.durationMin, km: view.drive.distanceKm })
                  : format(t.drive, { n: view.drive.durationMin })}
              </p>
            )}
            <p className="text-xs text-ink-500">{t.hint}</p>
          </div>
        )}
      </div>
      {(view.state === 'ok' || view.state === 'empty') && (
        <div className="flex flex-wrap items-center gap-x-4 text-sm">
          <span className="text-xs font-medium text-ink-500" data-testid="live-attribution">
            {t.attribution}
          </span>
          {view.mapsUrl && (
            <a href={view.mapsUrl} target="_blank" rel="noopener noreferrer" className={linkCls}>
              <MapIcon aria-hidden className="size-3.5" />
              {g.mapsDirections}
              <span className="sr-only"> {g.newWindow}</span>
            </a>
          )}
        </div>
      )}
    </section>
  );
}
