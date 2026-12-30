'use client';

import { useRef, useState, type KeyboardEvent, type ReactNode } from 'react';

/** One weekend shown at a time: chips as an ARIA tablist with arrow-key movement. */
export function WeekendTabs({
  label,
  tabs,
  panels,
}: {
  label: string;
  /** `short` is the phone label: day range over the month, so 4 chips fit at 375 px. */
  tabs: { id: string; label: string; short: { days: string; month: string } }[];
  panels: ReactNode[];
}) {
  const [selected, setSelected] = useState(0);
  const refs = useRef<(HTMLButtonElement | null)[]>([]);

  const move = (to: number) => {
    const next = (to + tabs.length) % tabs.length;
    setSelected(next);
    refs.current[next]?.focus();
  };

  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
    const keys: Record<string, number> = {
      ArrowRight: i + 1,
      ArrowLeft: i - 1,
      Home: 0,
      End: tabs.length - 1,
    };
    const to = keys[e.key];
    if (to === undefined) return;
    e.preventDefault();
    move(to);
  };

  return (
    <div>
      <div
        role="tablist"
        aria-label={label}
        className="grid grid-cols-4 gap-1.5 py-1 sm:flex sm:gap-2"
      >
        {tabs.map((tab, i) => {
          const active = i === selected;
          return (
            <button
              key={tab.id}
              ref={(el) => {
                refs.current[i] = el;
              }}
              type="button"
              role="tab"
              id={`weekend-tab-${tab.id}`}
              aria-selected={active}
              aria-controls={`weekend-panel-${tab.id}`}
              tabIndex={active ? 0 : -1}
              onClick={() => setSelected(i)}
              onKeyDown={(e) => onKeyDown(e, i)}
              className={`min-h-11 min-w-0 rounded-full px-1 text-xs font-semibold whitespace-nowrap ring-1 sm:shrink-0 sm:px-4 sm:text-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:ring-offset-2 ${
                active
                  ? 'bg-brand-600 text-on-fill ring-brand-600'
                  : 'bg-surface text-ink-700 ring-ink-100 hover:bg-ink-50'
              }`}
            >
              <span className="flex flex-col leading-tight sm:hidden">
                <span>{tab.short.days}</span>
                <span className="text-[11px] font-medium opacity-80">{tab.short.month}</span>
              </span>
              <span className="hidden sm:inline">{tab.label}</span>
            </button>
          );
        })}
      </div>
      {tabs.map((tab, i) => (
        <div
          key={tab.id}
          role="tabpanel"
          id={`weekend-panel-${tab.id}`}
          aria-labelledby={`weekend-tab-${tab.id}`}
          hidden={i !== selected}
          className="mt-4"
        >
          {panels[i]}
        </div>
      ))}
    </div>
  );
}
