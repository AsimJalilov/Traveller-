'use client';
import { useEffect } from 'react';

/**
 * Privacy-friendly product analytics (PostHog), only when NEXT_PUBLIC_POSTHOG_KEY is set:
 * in-memory persistence (no cookies or local storage), no autocapture of clicks/inputs,
 * no session recording, Do-Not-Track respected, no person profiles (we never identify users).
 */
export function Analytics() {
  useEffect(() => {
    const key = process.env.NEXT_PUBLIC_POSTHOG_KEY;
    if (!key) return;
    void import('posthog-js').then(({ default: posthog }) => {
      if (posthog.__loaded) return;
      posthog.init(key, {
        api_host: process.env.NEXT_PUBLIC_POSTHOG_HOST || 'https://eu.i.posthog.com',
        persistence: 'memory',
        autocapture: false,
        capture_pageview: 'history_change',
        capture_pageleave: false,
        disable_session_recording: true,
        disable_surveys: true,
        respect_dnt: true,
        person_profiles: 'never',
      });
    });
  }, []);
  return null;
}
