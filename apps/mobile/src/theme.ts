import type { VisaType } from './api-core';

/** Same palette as the web app (globals.css), AA contrast on white. */
export const colors = {
  bg: '#f6f8fb',
  card: '#ffffff',
  text: '#0f172a',
  muted: '#475569',
  border: '#e2e8f0',
  brand: '#0866d4',
  brandSoft: '#e6f2ff',
  warnBg: '#fff7e6',
  warnText: '#8a4b00',
  danger: '#b42318',
  /** Success text ("Saved"), AA on white. */
  success: '#11643a',
  /** Background behind success text (chips "✓ Bilet alınıb", "Oflayn"). */
  successBg: '#e3f6ea',
};

export const visaColors: Record<VisaType, { bg: string; text: string }> = {
  visa_free: { bg: '#e7f6ec', text: colors.success },
  visa_on_arrival: { bg: '#e6f6f7', text: '#0f5f66' },
  evisa: { bg: '#e6f2ff', text: '#0a4a96' },
  eta: { bg: '#f1ecfe', text: '#5b3aa6' },
  visa_required: { bg: '#fdecec', text: '#9f1d1d' },
};

export const radius = 16;

/**
 * Colour roles named after the iOS semantic colours (docs/specs/2026-12-30-ui-simplify.md §1.3).
 * Light values for now: the screens still use the light palette above, so the system dynamic
 * colours (`Color` from expo-router) come with dark mode in Phase D, all at once.
 * Contrast on white: label 16.9:1, secondaryLabel 5.89:1, tint 5.44:1, destructive 6.5:1.
 */
export const semantic = {
  label: '#0b1b33',
  secondaryLabel: '#56657f',
  separator: '#d9e0ec',
  groupedBackground: colors.bg,
  secondaryGroupedBackground: '#ffffff',
  tint: colors.brand,
  tintSoft: colors.brandSoft,
  destructive: colors.danger,
};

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
