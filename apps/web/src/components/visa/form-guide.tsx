'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUp, ChevronDown, Search, UserRound } from 'lucide-react';
import { filterFormFields, type FormFieldView } from '@travelapp/core';
import { format, type Messages } from '@travelapp/i18n';

type T = Messages['visaGuide'];

interface Field extends FormFieldView {
  key: string;
  sectionIndex: number;
}

/**
 * Field-by-field form guide: sticky section index (chips on phones, a column on desktop),
 * search, expand/collapse all, and sample values of the fictional person. Reading material
 * only: there is no copy, fill or submit action anywhere.
 */
export function FormGuide({
  t,
  fields,
  sections,
}: {
  t: T;
  fields: FormFieldView[];
  sections: { title: string; index: number; count: number }[];
}) {
  const f = t.form;
  const items: Field[] = useMemo(() => {
    let s = -1;
    return fields.map((x, i) => {
      if (sections.some((sec) => sec.index === i)) s++;
      return { ...x, key: `${i}-${x.fieldRef}`, sectionIndex: Math.max(0, s) };
    });
  }, [fields, sections]);
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState<Set<string>>(() => new Set());
  const [current, setCurrent] = useState(0);
  const [showTop, setShowTop] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);

  const visible = filterFormFields(items, query);
  const allOpen = visible.length > 0 && visible.every((x) => open.has(x.key));

  // Current section follows scrolling; "back to top" after two screens.
  useEffect(() => {
    const onScroll = () => {
      setShowTop(window.scrollY > window.innerHeight * 2);
      const heads = listRef.current?.querySelectorAll<HTMLElement>('[data-section]') ?? [];
      let idx = 0;
      for (const h of heads)
        if (h.getBoundingClientRect().top < 160) idx = Number(h.dataset.section);
      setCurrent(idx);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const jump = (i: number) => {
    const el = document.getElementById(`section-${i}`);
    if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    el.focus({ preventScroll: true });
    setCurrent(i);
  };

  const toggle = (key: string, on: boolean) =>
    setOpen((cur) => {
      const next = new Set(cur);
      if (on) next.add(key);
      else next.delete(key);
      return next;
    });

  const index = sections.length > 0 && (
    <nav aria-label={f.sectionsLabel}>
      <ul className="flex gap-2 overflow-x-auto pb-1 lg:flex-col lg:gap-0.5 lg:overflow-visible">
        {sections.map((s, i) => (
          <li key={s.index} className="shrink-0">
            <button
              type="button"
              aria-current={current === i ? 'true' : undefined}
              onClick={() => jump(i)}
              className={`min-h-11 rounded-full px-4 text-sm font-semibold whitespace-nowrap ring-1 transition lg:w-full lg:rounded-lg lg:px-3 lg:text-left lg:whitespace-normal ${
                current === i
                  ? 'bg-ink-900 text-on-fill ring-ink-900'
                  : 'bg-surface text-ink-700 ring-ink-200 hover:bg-ink-50'
              }`}
            >
              {`${i + 1}. ${s.title}`}
            </button>
          </li>
        ))}
      </ul>
    </nav>
  );

  return (
    <div className="mt-6 lg:grid lg:grid-cols-[16rem_1fr] lg:gap-8">
      <aside className="sticky top-16 z-10 -mx-4 bg-ink-50/95 px-4 py-2 backdrop-blur lg:top-24 lg:mx-0 lg:self-start lg:bg-transparent lg:p-0">
        {index}
      </aside>

      <div ref={listRef}>
        <div className="flex flex-wrap items-end gap-3">
          <label className="block flex-1 text-sm font-medium text-ink-700">
            {f.searchLabel}
            <span className="relative mt-1.5 block">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-500"
                aria-hidden
              />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={f.searchPlaceholder}
                className="block min-h-11 w-full rounded-xl bg-surface py-2.5 pr-3 pl-9 text-sm ring-1 ring-ink-200 focus:ring-2 focus:ring-brand-500 focus:outline-none"
              />
            </span>
          </label>
          <button
            type="button"
            onClick={() => setOpen(allOpen ? new Set() : new Set(visible.map((x) => x.key)))}
            className="min-h-11 rounded-xl px-3 text-sm font-semibold text-brand-700 hover:bg-brand-50"
          >
            {allOpen ? f.collapseAll : f.expandAll}
          </button>
        </div>

        {visible.length === 0 ? (
          <p role="status" className="mt-6 rounded-2xl bg-surface p-6 text-center text-ink-500">
            {f.noField}
          </p>
        ) : (
          <ul className="mt-4 space-y-2">
            {visible.map((x, idx) => {
              const startsSection = idx === 0 || visible[idx - 1]?.sectionIndex !== x.sectionIndex;
              const sectionHead = startsSection && sections[x.sectionIndex] ? x.sectionIndex : null;
              const isOpen = open.has(x.key);
              return (
                <li key={x.key}>
                  {sectionHead !== null && (
                    <h2
                      id={`section-${sectionHead}`}
                      data-section={sectionHead}
                      tabIndex={-1}
                      className="mt-6 mb-2 scroll-mt-36 text-base font-bold text-ink-900 first:mt-0"
                    >
                      {`${sectionHead + 1}. ${sections[sectionHead]?.title ?? ''}`}
                    </h2>
                  )}
                  <div className="rounded-2xl bg-surface shadow-soft ring-1 ring-ink-100">
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      aria-controls={`field-${x.key}`}
                      onClick={() => toggle(x.key, !isOpen)}
                      className="flex min-h-14 w-full items-start gap-3 rounded-2xl p-4 text-left"
                    >
                      <span className="shrink-0 rounded-lg bg-ink-100 px-2 py-0.5 font-mono text-xs font-bold whitespace-nowrap text-ink-700">
                        <span className="sr-only">{format(f.fieldRef, { ref: '' })}</span>
                        {x.fieldRef}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span lang="en" className="block font-semibold break-words text-ink-900">
                          {x.officialLabel}
                        </span>
                        <span className="mt-0.5 line-clamp-1 block text-sm text-ink-500">
                          {x.meaning}
                        </span>
                      </span>
                      <ChevronDown
                        className={`mt-1 size-5 shrink-0 text-ink-500 transition ${isOpen ? 'rotate-180' : ''}`}
                        aria-hidden
                      />
                    </button>
                    <div id={`field-${x.key}`} hidden={!isOpen} className="space-y-4 px-4 pb-4">
                      <div>
                        <h3 className="text-xs font-semibold text-ink-500 uppercase">
                          {f.meaning}
                        </h3>
                        <p className="mt-1 text-sm leading-relaxed text-ink-900">{x.meaning}</p>
                      </div>
                      <div>
                        <h3 className="text-xs font-semibold text-ink-500 uppercase">
                          {f.whatToWrite}
                        </h3>
                        <p className="mt-1 text-sm leading-relaxed whitespace-pre-line text-ink-900">
                          {x.whatToWrite}
                        </p>
                      </div>
                      {x.sampleValue && (
                        <div className="rounded-xl border-2 border-dashed border-ink-200 bg-ink-50 p-3">
                          <p className="inline-flex items-center gap-1.5 rounded-full bg-surface px-2.5 py-0.5 text-xs font-bold text-ink-700 ring-1 ring-ink-200">
                            <UserRound className="size-3.5" aria-hidden />
                            {t.sampleLabel}
                          </p>
                          <p className="mt-2 font-mono text-sm break-all text-ink-900">
                            {x.sampleValue}
                          </p>
                        </div>
                      )}
                      {x.tip && (
                        <div>
                          <h3 className="text-xs font-semibold text-ink-500 uppercase">{f.tip}</h3>
                          <p className="mt-1 text-sm leading-relaxed text-ink-700">{x.tip}</p>
                        </div>
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {showTop && (
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          className="fixed right-4 bottom-24 z-20 inline-flex min-h-11 items-center gap-1.5 rounded-full bg-ink-900 px-4 text-sm font-semibold text-on-fill shadow-soft lg:bottom-8"
        >
          <ArrowUp className="size-4" aria-hidden /> {f.backToTop}
        </button>
      )}
    </div>
  );
}
