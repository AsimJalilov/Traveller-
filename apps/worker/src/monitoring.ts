import * as Sentry from '@sentry/node';
import { scrubEvent } from '@travelapp/core';

let enabled = false;

/** Error tracking for the worker — only when SENTRY_DSN is set. No PII is sent. */
export function initMonitoring(env: Record<string, string | undefined> = process.env) {
  if (!env.SENTRY_DSN) return false;
  Sentry.init({
    dsn: env.SENTRY_DSN,
    environment: env.SENTRY_ENVIRONMENT || env.NODE_ENV,
    tracesSampleRate: 0,
    // Collect no personal data: no user info, cookies, query strings or bodies.
    dataCollection: { userInfo: false, cookies: false, urlQueryParams: false, httpBodies: [] },
    beforeSend: (event) => scrubEvent(event),
  });
  enabled = true;
  return true;
}

export function reportError(error: unknown, tags: Record<string, string | undefined> = {}) {
  if (!enabled) return;
  Sentry.captureException(error, {
    tags: Object.fromEntries(Object.entries(tags).filter(([, v]) => v !== undefined)) as Record<
      string,
      string
    >,
  });
}

export async function flushMonitoring() {
  if (enabled) await Sentry.flush(2000);
}
