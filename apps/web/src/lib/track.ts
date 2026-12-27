'use client';

/**
 * Custom PostHog event, only when analytics is configured and loaded (components/analytics.tsx).
 * Callers pass category, kind and percent only: never codes, brands or user text.
 */
export function track(event: string, props: Record<string, string | number>) {
  if (!process.env.NEXT_PUBLIC_POSTHOG_KEY) return;
  void import('posthog-js')
    .then(({ default: posthog }) => {
      if (posthog.__loaded) posthog.capture(event, props);
    })
    .catch(() => undefined);
}
