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
