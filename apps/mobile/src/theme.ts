import { Appearance } from 'react-native';
import type { VisaType } from './api-core';

/**
 * Colours follow the system appearance (light / dark; app.config `userInterfaceStyle:
 * 'automatic'`). Every role has its own dark value, chosen by hand and the same as the web dark
 * tokens (apps/web/src/app/globals.css), not an automatic inversion. Contrast of text roles,
 * dark: text 15.8:1 and muted 7.7:1 on card, brand 7.6:1, warnText 10.3:1, success 9.8:1,
 * danger 7.1:1; onFill 8.3:1 on brand. Light: AA on white as before.
 *
 * The values are read when a screen renders: `I18nProvider` re-renders every screen that calls
 * `useI18n()` (all of them) when the appearance changes, after `setColorScheme`. Module-level
 * style objects must use `themed()` so they are rebuilt per appearance.
 */
const LIGHT = {
  bg: '#f6f8fb',
  card: '#ffffff',
  text: '#0f172a',
  muted: '#475569',
  border: '#e2e8f0',
  /** Stronger outline (empty check boxes, inputs). */
  borderStrong: '#b8c0cc',
  brand: '#0866d4',
  brandSoft: '#e6f2ff',
  /** Text on brandSoft (chips, badges). */
  brandText: '#0a4a96',
  warnBg: '#fff7e6',
  warnText: '#8a4b00',
  danger: '#b42318',
  /** Background behind danger text (warnings, expired passport). */
  dangerBg: '#fdecec',
  /** Danger text on dangerBg. */
  dangerText: '#9f1239',
  /** Success text ("Saved"), AA on white. */
  success: '#11643a',
  /** Background behind success text (chips "✓ Bilet alınıb", "Oflayn"). */
  successBg: '#e3f6ea',
  /** Success fill (price bars at or under the target). */
  successFill: '#2f9e62',
  /** Quiet fill: info cards, neutral pills. */
  subtle: '#f1f5f9',
  /** Row background while pressed. */
  pressed: '#eef1f6',
  /** Text and icons on a filled control (brand, danger, success fill). */
  onFill: '#ffffff',
  /** Filled rating stars. */
  star: '#b26b00',
};
type Palette = typeof LIGHT;

const DARK: Palette = {
  bg: '#0b0f17',
  card: '#161b26',
  text: '#f2f5fa',
  muted: '#a3aec2',
  border: '#343d4f',
  borderStrong: '#4a5468',
  brand: '#6cb0ff',
  brandSoft: '#10213a',
  brandText: '#92c5ff',
  warnBg: '#261d0b',
  warnText: '#efc26d',
  danger: '#ff8076',
  dangerBg: '#2b1318',
  dangerText: '#f8a5ae',
  success: '#70d6a9',
  successBg: '#0c231a',
  successFill: '#4cc792',
  subtle: '#232a36',
  pressed: '#252c3a',
  onFill: '#0b1220',
  star: '#efc26d',
};

type Scheme = 'light' | 'dark';
let current: Scheme = Appearance.getColorScheme() === 'dark' ? 'dark' : 'light';

/** Called by the root provider with `useColorScheme()` before the screens render. */
export function setColorScheme(scheme: string | null | undefined) {
  current = scheme === 'dark' ? 'dark' : 'light';
}
export const isDark = () => current === 'dark';

/** An object whose properties always read the value for the current appearance. */
function live<T extends object>(light: T, dark: T): T {
  const out = {} as T;
  for (const k of Object.keys(light) as (keyof T)[])
    Object.defineProperty(out, k, {
      enumerable: true,
      get: () => (current === 'dark' ? dark : light)[k],
    });
  return out;
}

/**
 * Module-level style objects (StyleSheet.create, lookup tables of colours): built once per
 * appearance, on first use, so they pick up the dark values.
 */
export function themed<T extends object>(make: () => T): T {
  const cache: Partial<Record<Scheme, T>> = {};
  const get = () => (cache[current] ??= make());
  const keys = Object.keys(make()) as (keyof T)[];
  const out = {} as T;
  for (const k of keys) Object.defineProperty(out, k, { enumerable: true, get: () => get()[k] });
  return out;
}

export const colors: Palette = live(LIGHT, DARK);

export const visaColors: Record<VisaType, { bg: string; text: string }> = live(
  {
    visa_free: { bg: '#e7f6ec', text: LIGHT.success },
    visa_on_arrival: { bg: '#e6f6f7', text: '#0f5f66' },
    evisa: { bg: '#e6f2ff', text: '#0a4a96' },
    eta: { bg: '#f1ecfe', text: '#5b3aa6' },
    visa_required: { bg: '#fdecec', text: '#9f1d1d' },
  },
  {
    visa_free: { bg: '#0c231a', text: DARK.success },
    visa_on_arrival: { bg: '#0b2424', text: '#5fd0c4' },
    evisa: { bg: '#10213a', text: '#92c5ff' },
    eta: { bg: '#1d1631', text: '#b9a5f8' },
    visa_required: { bg: '#2b1318', text: '#f8a5ae' },
  },
);

export const radius = 16;

/**
 * Colour roles named after the iOS semantic colours (docs/specs/2026-12-30-ui-simplify.md §1.3),
 * light and dark. Contrast on white: label 16.9:1, secondaryLabel 5.89:1, tint 5.44:1,
 * destructive 6.5:1; dark on #161b26: 15.8:1, 7.7:1, 7.6:1, 7.1:1.
 */
export const semantic = live(
  {
    label: '#0b1b33',
    secondaryLabel: '#56657f',
    separator: '#d9e0ec',
    groupedBackground: LIGHT.bg,
    secondaryGroupedBackground: '#ffffff',
    tint: LIGHT.brand,
    tintSoft: LIGHT.brandSoft,
    destructive: LIGHT.danger,
  },
  {
    label: DARK.text,
    secondaryLabel: DARK.muted,
    separator: '#252c3a',
    groupedBackground: DARK.bg,
    secondaryGroupedBackground: DARK.card,
    tint: DARK.brand,
    tintSoft: DARK.brandSoft,
    destructive: DARK.danger,
  },
);

/** Apple text styles (pt). No fontFamily: SF on iOS, Roboto on Android. */
export const textStyle = {
  largeTitle: { fontSize: 34, lineHeight: 41, fontWeight: '700' },
  title1: { fontSize: 28, lineHeight: 34, fontWeight: '700' },
  title2: { fontSize: 22, lineHeight: 28, fontWeight: '700' },
  title3: { fontSize: 20, lineHeight: 25, fontWeight: '600' },
  headline: { fontSize: 17, lineHeight: 22, fontWeight: '600' },
  body: { fontSize: 17, lineHeight: 22, fontWeight: '400' },
  callout: { fontSize: 16, lineHeight: 21, fontWeight: '400' },
  subhead: { fontSize: 15, lineHeight: 20, fontWeight: '400' },
  footnote: { fontSize: 13, lineHeight: 18, fontWeight: '400' },
  caption: { fontSize: 12, lineHeight: 16, fontWeight: '500' },
} as const;

/** Inset groups and cards 12, buttons and inputs 10; use with borderCurve: 'continuous'. */
export const radii = { group: 12, control: 10 } as const;
