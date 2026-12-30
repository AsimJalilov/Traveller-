import 'server-only';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { ImageResponse } from 'next/og';
import { logoAspect, logoDataUri } from '@travelapp/brand';
import type { CardModel } from '@travelapp/core';
import {
  format,
  formatNumber,
  getMessages,
  plural,
  regionName,
  type Locale,
} from '@travelapp/i18n';
import { mapSvg, WORLD_MAP } from './map-svg';

/**
 * Share card PNG (spec "Share card"): story 1080×1920 or square 1080×1080, light theme, text in
 * the request locale. The logo always comes from `@travelapp/brand` (one source; no option
 * removes it). Only fields present in the card model (opted in) are drawn.
 */
export type CardFormat = 'story' | 'square';
export const CARD_SIZE: Record<CardFormat, { width: number; height: number }> = {
  story: { width: 1080, height: 1920 },
  square: { width: 1080, height: 1080 },
};

const INK_900 = '#0b1b33';
const INK_500 = '#56657f';
const TINT = '#0866d4';

/** Inter (latin, latin-ext for ə ğ ı ş, cyrillic) from @fontsource/inter, read once. */
function fontPath(file: string): string {
  const rel = path.join('node_modules', '@fontsource', 'inter', 'files', file);
  let dir = process.cwd();
  for (let i = 0; i < 4; i += 1) {
    const p = path.join(dir, rel);
    if (existsSync(p)) return p;
    const web = path.join(dir, 'apps', 'web', rel);
    if (existsSync(web)) return web;
    dir = path.dirname(dir);
  }
  throw new Error(`font not found: ${file}`);
}

const SUBSETS = ['latin', 'latin-ext', 'cyrillic'] as const;
/**
 * One family name per subset: with a single "Inter" family satori fell back to the 400 face for
 * Cyrillic glyphs in bold text; a family list keeps the weight per subset.
 */
const familyOf = (subset: (typeof SUBSETS)[number]) => `Inter ${subset}`;
const FONT_FAMILY = SUBSETS.map(familyOf).join(', ');

let fonts: { name: string; data: Buffer; weight: 400 | 800; style: 'normal' }[] | null = null;
function cardFonts() {
  fonts ??= SUBSETS.flatMap((subset) =>
    ([400, 800] as const).map((weight) => ({
      name: familyOf(subset),
      data: readFileSync(fontPath(`inter-${subset}-${weight}-normal.woff`)),
      weight,
      style: 'normal' as const,
    })),
  );
  return fonts;
}

export function renderCard(input: {
  model: CardModel;
  format: CardFormat;
  locale: Locale;
  host: string;
}): ImageResponse {
  const { model, locale } = input;
  const t = getMessages(locale);
  const tm = t.travelMap;
  const size = CARD_SIZE[input.format];
  const story = input.format === 'story';
  const pad = story ? 88 : 72;
  const mapWidth = size.width - pad * 2;
  const mapHeight = Math.round((mapWidth * WORLD_MAP.height) / WORLD_MAP.width);
  const map = `data:image/svg+xml;base64,${Buffer.from(
    mapSvg(new Set(model.codes), { visited: TINT, base: '#d3dcec', border: '#ffffff' }),
  ).toString('base64')}`;
  const logoHeight = 96;
  const logoWidth = Math.min(360, Math.round(logoHeight * logoAspect()));
  const big = story ? 200 : 150;
  const line = story ? 50 : 40;

  return new ImageResponse(
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        padding: pad,
        background: '#f5f7fb',
        color: INK_900,
        fontFamily: FONT_FAMILY,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', height: logoHeight }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={logoDataUri()} width={logoWidth} height={logoHeight} alt="" />
      </div>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={map} width={mapWidth} height={mapHeight} alt="" />
      <div style={{ display: 'flex', flexDirection: 'column', gap: story ? 28 : 18 }}>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 24 }}>
          <div style={{ fontSize: big, fontWeight: 800, lineHeight: 1, color: TINT }}>
            {formatNumber(locale, model.countries)}
          </div>
          <div style={{ fontSize: big * 0.36, fontWeight: 800 }}>
            {plural(locale, tm.stats.countries, model.countries)}
          </div>
        </div>
        {model.days !== undefined ? (
          <div style={{ fontSize: line, fontWeight: 800 }}>
            {plural(locale, tm.stats.daysCount, model.days)}
          </div>
        ) : null}
        {model.visaFree ? (
          <div style={{ fontSize: line * 0.8, fontWeight: 400, color: INK_900 }}>
            {format(tm.card.visaFreeLine, {
              passport: regionName(locale, model.visaFree.passport),
              seen: formatNumber(locale, model.visaFree.seen),
              total: formatNumber(locale, model.visaFree.total),
            })}
          </div>
        ) : null}
        {model.names && model.names.shown.length > 0 ? (
          <div style={{ fontSize: line * 0.66, lineHeight: 1.35, color: INK_900 }}>
            {model.names.shown.join(', ') +
              (model.names.more > 0
                ? ` ${format(tm.card.more, { count: formatNumber(locale, model.names.more) })}`
                : '')}
          </div>
        ) : null}
        {model.name ? (
          <div style={{ fontSize: line * 0.7, fontWeight: 800 }}>
            {format(tm.card.by, { name: model.name })}
          </div>
        ) : null}
        <div style={{ fontSize: 28, color: INK_500, marginTop: story ? 24 : 8 }}>{input.host}</div>
      </div>
    </div>,
    {
      ...size,
      fonts: cardFonts(),
      headers: { 'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer' },
    },
  );
}

/** Localized names for the card's country list. */
export const cardName = (locale: Locale) => (code: string) => regionName(locale, code);
