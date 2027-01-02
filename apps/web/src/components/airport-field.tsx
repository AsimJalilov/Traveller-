'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { format } from '@travelapp/i18n';
import { useAirportFieldContext } from './airport-field-context';

interface Hit {
  iata: string;
  name: string;
  city: string;
}
interface Group {
  city: string;
  country: string;
  countryName?: string;
  airports: Hit[];
}

/**
 * Airport picker: the user types a city, airport or country ("Bakı", "Casablanca", "istanbul")
 * and picks an airport; a city with several airports lists them all under the city. The form
 * gets the 3-letter code in a hidden input named `name`. A typed 3-letter code works as it is.
 */
export function AirportField({
  name,
  defaultCode = '',
  defaultLabel,
  required,
  inputClassName,
  id,
  ariaLabel,
  ariaDescribedBy,
  ariaInvalid,
  onCodeChange,
}: {
  name: string;
  defaultCode?: string;
  /** "Bakı (GYD)"; the code itself when not given. */
  defaultLabel?: string;
  required?: boolean;
  inputClassName?: string;
  id?: string;
  ariaLabel?: string;
  ariaDescribedBy?: string;
  ariaInvalid?: boolean;
  /** For forms that keep the origin in state instead of reading the hidden input. */
  onCodeChange?: (code: string) => void;
}) {
  const { locale, t } = useAirportFieldContext();
  const listId = useId();
  const [text, setText] = useState(defaultLabel ?? defaultCode);
  const [code, setCode] = useState(defaultCode);
  const [groups, setGroups] = useState<Group[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [active, setActive] = useState(0);
  const [picked, setPicked] = useState(!!defaultCode);
  const wrap = useRef<HTMLDivElement>(null);
  const hidden = useRef<HTMLInputElement>(null);

  const onChange = useRef(onCodeChange);
  useEffect(() => {
    onChange.current = onCodeChange;
  });
  useEffect(() => {
    onChange.current?.(code);
  }, [code]);

  const options = groups.flatMap((g) => g.airports.map((a) => ({ ...a, group: g })));

  useEffect(() => {
    const q = text.trim();
    if (picked || q.length < 2) return;
    const ctl = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(
          `/api/v1/airports/search?q=${encodeURIComponent(q)}&locale=${locale}`,
          { signal: ctl.signal },
        );
        const data = res.ok ? ((await res.json()) as { groups: Group[] }) : { groups: [] };
        setGroups(data.groups);
        setActive(0);
        // Until the user picks, the form sends the best match (or the typed code).
        const first = data.groups[0]?.airports[0]?.iata;
        setCode(/^[A-Za-z]{3}$/.test(q) && !first ? q.toUpperCase() : (first ?? q));
      } catch {
        /* aborted or offline: keep what was typed */
      } finally {
        setLoading(false);
      }
    }, 200);
    return () => {
      clearTimeout(timer);
      ctl.abort();
    };
  }, [text, locale, picked]);

  // Show "Bakı (GYD)" for a stored code when the page didn't pass a label.
  useEffect(() => {
    if (defaultLabel || !/^[A-Za-z]{3}$/.test(defaultCode)) return;
    const ctl = new AbortController();
    fetch(`/api/v1/airports/search?q=${encodeURIComponent(defaultCode)}&locale=${locale}`, {
      signal: ctl.signal,
    })
      .then((r) => (r.ok ? (r.json() as Promise<{ groups: Group[] }>) : { groups: [] }))
      .then(({ groups: gs }) => {
        const hit = gs.flatMap((g) => g.airports).find((a) => a.iata === defaultCode.toUpperCase());
        if (hit) setText((cur) => (cur === defaultCode ? `${hit.city} (${hit.iata})` : cur));
      })
      .catch(() => {});
    return () => ctl.abort();
  }, [defaultCode, defaultLabel, locale]);

  useEffect(() => {
    const close = (e: PointerEvent) => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, []);

  function pick(a: Hit) {
    setPicked(true);
    setCode(a.iata);
    setText(`${a.city} (${a.iata})`);
    setOpen(false);
    // Let forms that react to changes (filters, calendars) see the new code.
    queueMicrotask(() => hidden.current?.dispatchEvent(new Event('change', { bubbles: true })));
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setOpen(true);
      setActive((i) => Math.min(i + 1, options.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((i) => Math.max(i - 1, 0));
    } else if (e.key === 'Enter' && open && options[active]) {
      e.preventDefault();
      pick(options[active]);
    } else if (e.key === 'Escape') {
      setOpen(false);
    }
  }

  const showList = open && text.trim().length >= 2 && !picked;

  return (
    <div ref={wrap} className="relative w-full">
      <input
        id={id}
        type="text"
        role="combobox"
        aria-label={ariaLabel}
        aria-describedby={ariaDescribedBy}
        aria-invalid={ariaInvalid || undefined}
        aria-expanded={showList}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={showList && options[active] ? `${listId}-${active}` : undefined}
        value={text}
        required={required}
        placeholder={t.placeholder}
        autoComplete="off"
        spellCheck={false}
        maxLength={60}
        onChange={(e) => {
          setPicked(false);
          setLoading(true);
          setText(e.target.value);
          setOpen(true);
        }}
        onFocus={(e) => {
          if (picked) e.target.select();
        }}
        onKeyDown={onKeyDown}
        className={inputClassName}
      />
      <input ref={hidden} type="hidden" name={name} value={code} />
      {showList ? (
        <div
          id={listId}
          role="listbox"
          className="absolute left-0 top-full z-50 mt-2 max-h-80 w-full min-w-56 sm:w-[22rem] overflow-y-auto rounded-[0.875rem] bg-surface p-1.5 text-left shadow-lift ring-1 ring-separator"
        >
          {options.length === 0 ? (
            <p className="px-3 py-2.5 text-sm text-ink-500" role="status">
              {loading ? t.searching : t.noResults}
            </p>
          ) : (
            groups.map((g) => (
              <div key={`${g.city}-${g.country}`} role="group" aria-label={g.city}>
                <div className="px-3 pb-1 pt-2 text-xs font-semibold text-ink-500">
                  {g.city}
                  {g.countryName ? `, ${g.countryName}` : ''}
                  {g.airports.length > 1 ? (
                    <span className="font-normal">
                      {' · '}
                      {format(t.allAirports, { count: g.airports.length })}
                    </span>
                  ) : null}
                </div>
                {g.airports.map((a) => {
                  const i = options.findIndex((o) => o.iata === a.iata);
                  return (
                    <div
                      key={a.iata}
                      id={`${listId}-${i}`}
                      role="option"
                      aria-selected={i === active}
                      onPointerDown={(e) => e.preventDefault()}
                      onClick={() => pick(a)}
                      onMouseEnter={() => setActive(i)}
                      className={`flex min-h-11 cursor-pointer items-center gap-3 rounded-[0.5rem] px-3 py-1.5 text-sm ${
                        i === active ? 'bg-ink-50' : ''
                      }`}
                    >
                      <span className="w-10 shrink-0 font-semibold text-brand-600">{a.iata}</span>
                      <span className="min-w-0 flex-1 line-clamp-2 text-label">{a.name}</span>
                    </div>
                  );
                })}
              </div>
            ))
          )}
        </div>
      ) : null}
    </div>
  );
}
