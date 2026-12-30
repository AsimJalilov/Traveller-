'use client';

import { useEffect } from 'react';
import { track } from '@/lib/track';

/** One PostHog event on mount (flags and buckets only: never codes, ids or names). */
export function TrackMapEvent({
  event,
  props = {},
}: {
  event: 'travel_map_opened' | 'travel_map_public_viewed';
  props?: Record<string, string | number>;
}) {
  const key = JSON.stringify(props);
  useEffect(() => {
    track(event, JSON.parse(key) as Record<string, string | number>);
  }, [event, key]);
  return null;
}
