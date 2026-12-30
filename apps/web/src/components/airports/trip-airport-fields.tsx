'use client';

import { useState } from 'react';
import { Plus, X } from 'lucide-react';
import type { Messages } from '@travelapp/i18n';

export interface FormAirport {
  code: string;
  cityCode: string;
  countryCode: string;
  countryName: string;
  name: string;
  city: string;
}

/** More arrival choices than this (a whole country, e.g. ES) use a select instead of chips. */
const ARRIVAL_CHIPS_MAX = 4;

export interface TripAirportOptions {
  /** Published airports only (drafts are never pickable). */
  pickable: FormAirport[];
  /** Published arrival choices per destination country (main city first, then the country). */
  arrivalByDestination: Record<string, string[]>;
}

/**
 * "Hava limanları (istəyə bağlı)" fieldset of the trip form: arrival airport (only when the
 * destination country has more than one published airport: chips for a few, a select for many)
 * and up to two change airports (grouped by country). Hidden when no airport is published.
 */
export function TripAirportFields({
  t,
  options,
  destination,
  origin,
  initial,
  error,
}: {
  t: Messages['airportGuide'];
  options: TripAirportOptions;
  destination: string;
  origin: string;
  initial: { arrivalAirport: string | null; transitAirports: string[] };
  error: string | null;
}) {
  const f = t.form;
  const [arrival, setArrival] = useState(initial.arrivalAirport ?? '');
  const [t1, setT1] = useState(initial.transitAirports[0] ?? '');
  const [t2, setT2] = useState(initial.transitAirports[1] ?? '');
  const [second, setSecond] = useState(!!initial.transitAirports[1]);
  if (options.pickable.length === 0) return null;

  const byCode = new Map(options.pickable.map((a) => [a.code, a]));
  const arrivals = (options.arrivalByDestination[destination] ?? []).filter((c) => byCode.has(c));
  const o = origin.trim().toUpperCase();
  const isDeparture = (a: FormAirport) => a.code === o || a.cityCode === o;
  const arrivalValue = arrivals.includes(arrival) ? arrival : '';
  // Default arrivals are the main city's airports (first of the list, same city code).
  const mainCity = byCode.get(arrivals[0] ?? '')?.cityCode;
  const isArrival = (a: FormAirport) =>
    arrivalValue
      ? a.code === arrivalValue
      : !!mainCity && a.cityCode === mainCity && arrivals.includes(a.code);
  const groups = (exclude: string) => {
    const out = new Map<string, FormAirport[]>();
    for (const a of options.pickable) {
      if (isDeparture(a) || isArrival(a) || a.code === exclude) continue;
      const list = out.get(a.countryName) ?? [];
      list.push(a);
      out.set(a.countryName, list);
    }
    return [...out.entries()];
  };
  const ring = error ? 'ring-2 ring-rose-400' : '';

  const select = (
    id: string,
    label: string,
    value: string,
    onChange: (v: string) => void,
    exclude: string,
  ) => (
    <div>
      <label htmlFor={id} className="block text-sm font-semibold text-ink-700">
        {label}
      </label>
      <div className="mt-1.5 flex items-center gap-2">
        <select
          id={id}
          name="transitAirports"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className={`input min-h-12 ${ring}`}
          aria-invalid={!!error}
          aria-describedby={error ? 'trip-airports-error' : undefined}
        >
          <option value="">{value ? f.none : f.choose}</option>
          {groups(exclude).map(([country, list]) => (
            <optgroup key={country} label={country}>
              {list.map((a) => (
                <option key={a.code} value={a.code}>
                  {`${a.city} — ${a.name} (${a.code})`}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
        {value && (
          <button
            type="button"
            aria-label={f.remove}
            onClick={() => onChange('')}
            className="grid size-11 shrink-0 place-items-center rounded-full text-ink-500 ring-1 ring-ink-200 hover:bg-ink-50"
          >
            <X aria-hidden className="size-4" />
          </button>
        )}
      </div>
    </div>
  );

  return (
    <fieldset id="airports" className="scroll-mt-24 space-y-4 border-t border-ink-100 pt-5">
      <input type="hidden" name="airportsField" value="1" />
      <legend className="block text-sm font-semibold text-ink-700">{f.legend}</legend>
      <p className="-mt-2 text-sm text-ink-500">{f.hint}</p>

      {arrivals.length > 1 && arrivals.length <= ARRIVAL_CHIPS_MAX && (
        <div>
          <p id="trip-arrival-label" className="text-sm font-semibold text-ink-700">
            {f.arrival}
          </p>
          <input type="hidden" name="arrivalAirport" value={arrivalValue} />
          <div
            role="radiogroup"
            aria-labelledby="trip-arrival-label"
            className="mt-1.5 flex flex-wrap gap-1.5"
          >
            {['', ...arrivals].map((code) => {
              const a = byCode.get(code);
              const label = a ? `${a.name} (${a.code})` : f.arrivalAny;
              return (
                <button
                  key={code || 'any'}
                  type="button"
                  role="radio"
                  aria-checked={arrivalValue === code}
                  onClick={() => setArrival(code)}
                  className={`min-h-11 rounded-full px-3 text-sm font-semibold ring-1 transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 ${
                    arrivalValue === code
                      ? 'bg-brand-600 text-on-fill ring-brand-600'
                      : 'bg-surface text-ink-700 ring-ink-200 hover:bg-brand-50'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>
      )}
      {arrivals.length > ARRIVAL_CHIPS_MAX && (
        <div>
          <label htmlFor="trip-arrival" className="block text-sm font-semibold text-ink-700">
            {f.arrival}
          </label>
          <select
            id="trip-arrival"
            name="arrivalAirport"
            value={arrivalValue}
            onChange={(e) => setArrival(e.target.value)}
            className="input mt-1.5 min-h-12"
          >
            <option value="">{f.arrivalAny}</option>
            {arrivals.flatMap((code) => {
              const a = byCode.get(code);
              return a ? (
                <option key={code} value={code}>{`${a.city} — ${a.name} (${a.code})`}</option>
              ) : (
                []
              );
            })}
          </select>
        </div>
      )}

      {select(
        'trip-transit-1',
        f.transit1,
        t1,
        (v) => {
          // Clearing the first change moves the second one up.
          setT1(v || t2);
          if (!v) {
            setT2('');
            setSecond(false);
          }
        },
        t2,
      )}
      {t1 && !second && (
        <button
          type="button"
          onClick={() => setSecond(true)}
          className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-brand-600 hover:underline"
        >
          <Plus aria-hidden className="size-4" />
          {f.addSecond.replace(/^\+\s*/, '')}
        </button>
      )}
      {t1 && second && select('trip-transit-2', f.transit2, t2, setT2, t1)}
      {error && (
        <p id="trip-airports-error" role="alert" className="text-sm font-medium text-rose-700">
          {error}
        </p>
      )}
    </fieldset>
  );
}
