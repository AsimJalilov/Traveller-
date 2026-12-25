import type { TripSummary } from './api-core';
import { colors } from './theme';

/** Countdown pill colours (the text is always shown too, never colour alone). */
export function countdownColors(kind: TripSummary['countdown']['kind']) {
  if (kind === 'ended') return { bg: '#eef0f3', text: colors.muted };
  if (kind === 'upcoming') return { bg: colors.brandSoft, text: colors.brand };
  return { bg: '#e3f6ea', text: colors.success };
}
