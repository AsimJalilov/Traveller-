'use client';

import { useEffect } from 'react';
import { track } from '@/lib/track';

/** Fires one PostHog event on mount (codes and counts only: never text, query, city or author). */
export function TrackTipEvent({
  event,
  props,
}: {
  event: 'travel_tip_viewed' | 'travel_tip_searched';
  props: Record<string, string | number>;
}) {
  const key = JSON.stringify(props);
  useEffect(() => {
    track(event, JSON.parse(key) as Record<string, string | number>);
  }, [event, key]);
  return null;
}
