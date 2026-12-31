'use client';

import { useId, useRef, useState } from 'react';
import { Loader2, Plus, X } from 'lucide-react';
import type { Messages } from '@travelapp/i18n';
import { buttonClass } from '@/components/ui/button';
import type { TransitView } from '@/lib/transit-view';
import { HeldVisaChips, type HeldLabels, type HeldValue } from './held-visas';
import { TransitResult } from './transit-result';

type T = Messages['transit'];

const BUCKETS = ['lt6', '6to12', '12to24', 'gt24', 'night', 'unknown'] as const;
const MAX_VIA = 3;

interface Via {
  key: number;
  airport: string;
  layover: (typeof BUCKETS)[number];
  leaves: boolean;
}

export interface CheckerPrefill {
  passport: string;
  from: string;
  to: string;
  via: string[];
  date: string;
}

const field =
  'mt-1.5 block w-full rounded-control border-0 bg-surface px-3.5 py-2.5 text-body text-label ring-1 ring-separator placeholder:text-secondary-label focus:ring-2 focus:ring-tint focus:outline-none aria-[invalid=true]:ring-rose-400';

const code3 = (v: string) =>
  v
    .toUpperCase()
    .replace(/[^A-Z]/g, '')
    .slice(0, 3);

/**
 * Tranzit viza yoxlaması form: results come from POST /api/v1/transit-check and are never put
 * in the URL or stored; the held visas are used for this one check only.
 */
export function TransitChecker({
  t,
  locale,
  passports,
  passportNames,
  heldLabels,
  prefill,
  rateLimitText,
}: {
  t: T;
  locale: string;
  passports: string[];
  passportNames: Record<string, string>;
  heldLabels: HeldLabels;
  prefill: CheckerPrefill;
  rateLimitText: string;
}) {
  const id = useId();
  const c = t.checker;
  const seq = useRef(prefill.via.length + 1);
  const [passport, setPassport] = useState(prefill.passport);
  const [from, setFrom] = useState(prefill.from);
  const [to, setTo] = useState(prefill.to);
  const [via, setVia] = useState<Via[]>(
    (prefill.via.length ? prefill.via : ['']).slice(0, MAX_VIA).map((airport, i) => ({
      key: i,
      airport,
      layover: 'unknown',
      leaves: false,
    })),
  );
  const [held, setHeld] = useState<HeldValue>({ visas: [], residence: [], none: false });
  const [heldAnswered, setHeldAnswered] = useState(false);
  const [date, setDate] = useState(prefill.date);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [topError, setTopError] = useState<string | null>(null);
  const [result, setResult] = useState<TransitView | null>(null);
  const [ask, setAsk] = useState(false);
  const resultHeading = useRef<HTMLHeadingElement>(null);

  const errText = (k: string) => {
    const code = errors[k];
    return code ? ((c.errors as Record<string, string>)[code] ?? c.errors.failed) : null;
  };

  async function check() {
    setBusy(true);
    setTopError(null);
    try {
      const res = await fetch(`/api/v1/transit-check?locale=${locale}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          passport,
          from,
          to,
          via: via.map((v) => ({ airport: v.airport, layover: v.layover, leaves: v.leaves })),
          heldVisas: heldAnswered ? held.visas : null,
          heldResidence: heldAnswered ? held.residence : null,
          travelDate: date,
        }),
      });
      if (res.status === 429) {
        setTopError(rateLimitText);
        return;
      }
      const body = (await res.json().catch(() => null)) as
        (TransitView & { error?: string; errors?: Record<string, string> }) | null;
      if (res.status === 400 && body?.errors) {
        setErrors(body.errors);
        setResult(null);
        return;
      }
      if (!res.ok || !body) {
        setTopError(c.errors.failed);
        return;
      }
      setErrors({});
      setResult(body);
      setAsk(body.askHeld && !heldAnswered);
      requestAnimationFrame(() => resultHeading.current?.focus());
    } catch {
      setTopError(c.errors.failed);
    } finally {
      setBusy(false);
    }
  }

  const setV = (key: number, patch: Partial<Via>) =>
    setVia((list) => list.map((v) => (v.key === key ? { ...v, ...patch } : v)));
  const onHeld = (v: HeldValue) => {
    setHeld(v);
    setHeldAnswered(true);
  };

  return (
    <div className="space-y-6">
      <form
        noValidate
        aria-busy={busy}
        onSubmit={(e) => {
          e.preventDefault();
          void check();
        }}
        className="space-y-5 rounded-group bg-surface p-4 ring-1 ring-separator sm:p-6"
      >
        {topError ? (
          <p role="alert" className="rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-800">
            {topError}
          </p>
        ) : null}
        <label className="block text-sm font-semibold text-label">
          {c.passport}
          <select
            name="passport"
            value={passport}
            onChange={(e) => setPassport(e.target.value)}
            className={field}
            aria-invalid={!!errors.passport}
          >
            {passports.map((p) => (
              <option key={p} value={p}>
                {passportNames[p] ?? p}
              </option>
            ))}
          </select>
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          {(
            [
              ['from', c.from, from, setFrom],
              ['to', c.to, to, setTo],
            ] as const
          ).map(([k, label, v, set]) => (
            <div key={k}>
              <label htmlFor={`${id}-${k}`} className="block text-sm font-semibold text-label">
                {label}
              </label>
              <input
                id={`${id}-${k}`}
                name={k}
                value={v}
                onChange={(e) => set(code3(e.target.value))}
                autoComplete="off"
                autoCapitalize="characters"
                inputMode="text"
                placeholder="GYD"
                aria-invalid={!!errors[k]}
                aria-describedby={`${id}-${k}-hint`}
                className={`${field} uppercase`}
              />
              <p id={`${id}-${k}-hint`} className="mt-1 text-xs text-secondary-label">
                {errText(k) ? (
                  <span className="font-semibold text-rose-700">{errText(k)}</span>
                ) : (
                  c.codeHint
                )}
              </p>
            </div>
          ))}
        </div>

        <fieldset className="space-y-3">
          <legend className="text-sm font-semibold text-label">{c.via}</legend>
          {via.map((v, i) => {
            const n = i + 1;
            const err = errText(`via.${i}`);
            return (
              <div
                key={v.key}
                className="space-y-3 rounded-xl bg-canvas p-3 ring-1 ring-separator"
                data-testid="transit-via"
              >
                <div className="flex items-end gap-2">
                  <div className="min-w-0 flex-1">
                    <label
                      htmlFor={`${id}-via-${v.key}`}
                      className="block text-sm font-medium text-label"
                    >
                      {c.viaAirport.replace('{n}', String(n))}
                    </label>
                    <input
                      id={`${id}-via-${v.key}`}
                      name={`via-${i}`}
                      value={v.airport}
                      onChange={(e) => setV(v.key, { airport: code3(e.target.value) })}
                      autoComplete="off"
                      autoCapitalize="characters"
                      placeholder="IST"
                      aria-invalid={!!err}
                      className={`${field} uppercase`}
                    />
                  </div>
                  {via.length > 1 ? (
                    <button
                      type="button"
                      onClick={() => setVia((l) => l.filter((x) => x.key !== v.key))}
                      aria-label={c.remove}
                      className="inline-flex size-11 shrink-0 items-center justify-center rounded-control text-secondary-label hover:bg-ink-50"
                    >
                      <X aria-hidden className="size-5" />
                    </button>
                  ) : null}
                </div>
                {err ? <p className="text-xs font-semibold text-rose-700">{err}</p> : null}
                <label className="block text-sm font-medium text-label">
                  {v.airport.length === 3
                    ? c.layoverFor.replace('{airport}', v.airport)
                    : c.layover}
                  <select
                    value={v.layover}
                    onChange={(e) => setV(v.key, { layover: e.target.value as Via['layover'] })}
                    className={field}
                  >
                    {BUCKETS.map((b) => (
                      <option key={b} value={b}>
                        {c.buckets[b]}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="flex min-h-11 items-start gap-3 text-sm text-label">
                  <input
                    type="checkbox"
                    checked={v.leaves}
                    onChange={(e) => setV(v.key, { leaves: e.target.checked })}
                    className="mt-0.5 size-5 shrink-0 accent-tint"
                  />
                  <span>{c.leaves}</span>
                </label>
              </div>
            );
          })}
          {errText('via') ? (
            <p className="text-sm font-semibold text-rose-700">{errText('via')}</p>
          ) : !via.some((v) => v.airport) ? (
            <p className="text-sm text-secondary-label">{c.empty}</p>
          ) : null}
          {via.length < MAX_VIA ? (
            <button
              type="button"
              onClick={() =>
                setVia((l) => [
                  ...l,
                  { key: seq.current++, airport: '', layover: 'unknown', leaves: false },
                ])
              }
              className={buttonClass({ variant: 'plain' })}
            >
              <Plus aria-hidden className="size-4" /> {c.add}
            </button>
          ) : null}
        </fieldset>

        <div className="space-y-2">
          <p className="text-sm font-semibold text-label">{t.held.title}</p>
          <HeldVisaChips
            value={held}
            onChange={onHeld}
            labels={heldLabels}
            idPrefix={`${id}-held`}
          />
          <p className="text-xs text-secondary-label">{t.held.checkerNote}</p>
          {errText('held') ? (
            <p className="text-sm font-semibold text-rose-700">{errText('held')}</p>
          ) : null}
        </div>

        <label className="block text-sm font-semibold text-label sm:max-w-xs">
          {c.date}
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            aria-invalid={!!errors.travelDate}
            className={field}
          />
          {errText('travelDate') ? (
            <span className="mt-1 block text-xs font-semibold text-rose-700">
              {errText('travelDate')}
            </span>
          ) : null}
        </label>

        <button
          type="submit"
          disabled={busy}
          className={`${buttonClass({ variant: 'filled', size: 'lg' })} w-full sm:w-auto`}
          data-testid="transit-submit"
        >
          {busy ? <Loader2 aria-hidden className="size-5 animate-spin" /> : null}
          {busy ? c.checking : c.submit}
        </button>
      </form>

      <section aria-live="polite" aria-labelledby={`${id}-result`}>
        {result ? (
          <div className="space-y-4">
            <h2
              id={`${id}-result`}
              ref={resultHeading}
              tabIndex={-1}
              className="text-title-2 text-label focus:outline-none"
            >
              {t.summary}
            </h2>
            <TransitResult
              view={result}
              t={t}
              footer={
                ask ? (
                  <div className="space-y-3 rounded-group bg-surface p-4 ring-1 ring-separator">
                    <p className="text-sm font-semibold text-label">{t.held.question}</p>
                    <HeldVisaChips
                      value={held}
                      onChange={onHeld}
                      labels={heldLabels}
                      idPrefix={`${id}-held2`}
                    />
                    <button
                      type="button"
                      onClick={() => void check()}
                      className={buttonClass({ variant: 'tinted' })}
                    >
                      {t.held.recheck}
                    </button>
                  </div>
                ) : null
              }
            />
          </div>
        ) : (
          <h2 id={`${id}-result`} className="sr-only">
            {t.summary}
          </h2>
        )}
      </section>
    </div>
  );
}
