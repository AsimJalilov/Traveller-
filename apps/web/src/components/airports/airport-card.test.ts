import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { AirportCardView } from '@travelapp/core';
import { getMessages } from '@travelapp/i18n';

vi.mock('next/link', () => ({
  default: ({ href, children, ...rest }: { href: string; children: unknown }) =>
    createElement('a', { href, ...rest }, children as never),
}));

const { AirportCard } = await import('./airport-card');
const { mapsEmbedKey } = await import('@/lib/maps-embed');

vi.mock('server-only', () => ({}));

const t = getMessages('az').airportGuide;
const airport: AirportCardView = {
  code: 'LHR',
  role: 'arrival',
  name: 'Heathrow',
  city: 'London',
  countryCode: 'GB',
  terminals: null,
  cityNote: null,
  officialUrl: null,
  transport: [],
  transportTotal: 0,
  transit: { kind: 'unknown' },
};

const render = (props: Partial<Parameters<typeof AirportCard>[0]> = {}) =>
  renderToStaticMarkup(
    createElement(AirportCard, { t, airport, variant: 'compact', locale: 'az', ...props }),
  );

const attr = (html: string, testId: string, name: string) => {
  const tag = html.match(new RegExp(`<[^>]*data-testid="${testId}"[^>]*>`))?.[0] ?? '';
  return (tag.match(new RegExp(`${name}="([^"]*)"`))?.[1] ?? '').replace(/&amp;/g, '&');
};

describe('AirportCard map (free Google Maps Embed API)', () => {
  it('without a key: only the directions link, no map and no Google frame', () => {
    const html = render();
    expect(html).not.toContain('data-testid="airport-map"');
    expect(html).not.toContain('<iframe');
    const href = new URL(attr(html, 'airport-maps-link', 'href'));
    expect(href.pathname).toBe('/maps/dir/');
    expect(attr(html, 'airport-maps-link', 'target')).toBe('_blank');
  });

  it('with a key: a click-to-load placeholder (no iframe until the tap) next to the link', () => {
    const html = render({ mapsEmbedKey: 'embed-key' });
    expect(html).toContain('data-testid="airport-map"');
    expect(html).toContain('data-state="placeholder"');
    expect(html).toContain(t.map.show);
    expect(html).toContain(t.map.hint);
    expect(html).not.toContain('<iframe');
    expect(html).not.toContain('embed-key');
    expect(html).toContain('data-testid="airport-maps-link"');
  });

  it('no map for an airport without a city', () => {
    const html = render({ mapsEmbedKey: 'k', airport: { ...airport, city: null } });
    expect(html).not.toContain('data-testid="airport-map"');
  });

  it('live routes block only when enabled (off by default)', () => {
    expect(render()).not.toContain('data-testid="live-routes"');
    expect(render({ liveRoutes: true })).toContain('data-testid="live-routes"');
  });
});

describe('mapsEmbedKey', () => {
  it('reads NEXT_PUBLIC_GOOGLE_MAPS_EMBED_KEY, empty → null', () => {
    expect(mapsEmbedKey({})).toBeNull();
    expect(mapsEmbedKey({ NEXT_PUBLIC_GOOGLE_MAPS_EMBED_KEY: '  ' })).toBeNull();
    expect(mapsEmbedKey({ NEXT_PUBLIC_GOOGLE_MAPS_EMBED_KEY: ' abc ' })).toBe('abc');
  });
});
