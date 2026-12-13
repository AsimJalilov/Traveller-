'use client';

import { useState } from 'react';
import { ComposableMap, Geographies, Geography, ZoomableGroup } from 'react-simple-maps';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowRight,
  CalendarDays,
  ExternalLink,
  Minus,
  Plus,
  RotateCcw,
  X,
} from 'lucide-react';
import { worldCountries } from '@/lib/geo/world';
import { VISA_FILL } from '@/lib/visa-colors';
import type { VisaType } from '@travelapp/core';
import type { Messages } from '@travelapp/i18n';
import { VisaBadge } from './visa-badge';

export interface MapCountry {
  code: string;
  name: string;
  flag: string;
  type: VisaType;
  /** Matches the active filter. Non-matching countries are dimmed. */
  matches: boolean;
  maxStayLabel: string | null;
  freshnessLabel: string;
  stale: boolean;
  sourceUrl: string;
  sourceLabel: string;
  href: string;
}

const NO_DATA = '#dfe5ee';
const DIMMED = '#eef1f6';
const HOME = 'var(--color-ink-700)';

export function VisaMap({
  countries,
  homeId,
  homeName,
  t,
  visaTypes,
  detailsLabel,
}: {
  countries: Record<string, MapCountry>;
  homeId: string | null;
  homeName: string;
  t: Messages['map'];
  visaTypes: Messages['visaType'];
  detailsLabel: string;
}) {
  const [selected, setSelected] = useState<MapCountry | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  const [position, setPosition] = useState({ coordinates: [20, 25] as [number, number], zoom: 1 });

  const zoom = (factor: number) =>
    setPosition((p) => ({ ...p, zoom: Math.min(8, Math.max(1, p.zoom * factor)) }));

  return (
    <div className="relative overflow-hidden rounded-[1.75rem] bg-gradient-to-b from-sky-50 to-white ring-1 ring-ink-100">
      <ComposableMap
        projection="geoEqualEarth"
        projectionConfig={{ scale: 175 }}
        width={900}
        height={440}
        className="h-auto w-full touch-pan-y"
        role="group"
        aria-label={t.title}
      >
        <ZoomableGroup
          center={position.coordinates}
          zoom={position.zoom}
          minZoom={1}
          maxZoom={8}
          onMoveEnd={(p) =>
            setPosition((prev) => ({
              coordinates: p.coordinates ?? prev.coordinates,
              zoom: p.zoom ?? prev.zoom,
            }))
          }
        >
          <Geographies geography={worldCountries}>
            {({ geographies }) =>
              geographies.map((geo) => {
                const id = String(geo.id);
                const c = countries[id];
                const isHome = id === homeId;
                const fill = isHome ? HOME : c ? (c.matches ? VISA_FILL[c.type] : DIMMED) : NO_DATA;
                const interactive = !!c && c.matches;
                const active = selected?.code === c?.code;
                return (
                  <Geography
                    key={geo.rsmKey}
                    geography={geo}
                    tabIndex={interactive ? 0 : -1}
                    role={interactive ? 'button' : undefined}
                    aria-label={interactive ? `${c.name}: ${visaTypes[c.type]}` : undefined}
                    onClick={() => interactive && setSelected(c)}
                    onKeyDown={(e) => {
                      if (interactive && (e.key === 'Enter' || e.key === ' ')) {
                        e.preventDefault();
                        setSelected(c);
                      }
                    }}
                    onMouseEnter={() => setHovered(c?.name ?? (isHome ? homeName : null))}
                    onMouseLeave={() => setHovered(null)}
                    className={`transition-[fill,filter] duration-200 outline-none ${interactive ? 'cursor-pointer hover:brightness-90 focus-visible:brightness-90' : ''}`}
                    style={{
                      fill,
                      stroke: active ? 'var(--color-ink-900)' : '#ffffff',
                      strokeWidth: active ? 1.2 : 0.5,
                    }}
                  />
                );
              })
            }
          </Geographies>
        </ZoomableGroup>
      </ComposableMap>

      {hovered && (
        <div className="pointer-events-none absolute top-3 left-3 hidden rounded-full bg-white/95 px-3 py-1.5 text-sm font-semibold shadow-soft ring-1 ring-ink-100 sm:block">
          {hovered}
        </div>
      )}

      <div className="absolute top-3 right-3 flex flex-col overflow-hidden rounded-xl bg-white shadow-soft ring-1 ring-ink-100">
        {[
          { label: t.zoomIn, icon: Plus, onClick: () => zoom(1.6) },
          { label: t.zoomOut, icon: Minus, onClick: () => zoom(1 / 1.6) },
          {
            label: t.reset,
            icon: RotateCcw,
            onClick: () => setPosition({ coordinates: [20, 25], zoom: 1 }),
          },
        ].map(({ label, icon: Icon, onClick }) => (
          <button
            key={label}
            type="button"
            onClick={onClick}
            aria-label={label}
            title={label}
            className="grid size-9 place-items-center border-b border-ink-100 text-ink-700 last:border-b-0 hover:bg-ink-50"
          >
            <Icon className="size-4" />
          </button>
        ))}
      </div>

      {selected ? (
        <div
          role="dialog"
          aria-label={selected.name}
          className="m-3 mt-0 rounded-2xl bg-white p-4 shadow-lift ring-1 ring-ink-100 sm:absolute sm:bottom-3 sm:left-3 sm:m-0 sm:w-80"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="text-3xl" aria-hidden>
                {selected.flag}
              </span>
              <div>
                <p className="font-semibold">{selected.name}</p>
                <div className="mt-1">
                  <VisaBadge type={selected.type} label={visaTypes[selected.type]} />
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setSelected(null)}
              aria-label={t.close}
              className="rounded-lg p-1.5 text-ink-500 hover:bg-ink-50"
            >
              <X className="size-4" />
            </button>
          </div>
          {selected.maxStayLabel && (
            <p className="mt-3 flex items-center gap-1.5 text-sm text-ink-700">
              <CalendarDays className="size-4 text-ink-500" aria-hidden /> {selected.maxStayLabel}
            </p>
          )}
          <div className="mt-3 flex items-center justify-between border-t border-ink-100 pt-3 text-xs">
            <span
              className={
                selected.stale
                  ? 'flex items-center gap-1 font-medium text-amber-700'
                  : 'text-ink-500'
              }
            >
              {selected.stale && <AlertTriangle className="size-3.5" aria-hidden />}
              {selected.freshnessLabel}
            </span>
            <Link
              href={selected.href}
              className="mr-3 ml-auto inline-flex items-center gap-1 rounded-lg bg-brand-600 px-3 py-1.5 font-semibold text-white hover:bg-brand-700"
            >
              {detailsLabel} <ArrowRight className="size-3.5" aria-hidden />
            </Link>
            <a
              href={selected.sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={selected.sourceLabel}
              title={selected.sourceLabel}
              className="text-ink-500 hover:text-brand-600"
            >
              <ExternalLink className="size-4" />
            </a>
          </div>
        </div>
      ) : (
        <p className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full bg-white/90 px-3 py-1 text-xs whitespace-nowrap text-ink-500 ring-1 ring-ink-100">
          {t.hint}
        </p>
      )}
    </div>
  );
}
