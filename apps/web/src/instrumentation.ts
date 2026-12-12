import type { captureRequestError } from '@sentry/nextjs';

/** Sentry for the server and edge runtimes — only when SENTRY_DSN is set. No PII is sent. */
export async function register() {
  if (!process.env.SENTRY_DSN) return;
  const [Sentry, { scrubEvent }] = await Promise.all([
    import('@sentry/nextjs'),
    import('@travelapp/core'),
  ]);
  Sentry.init({
    dsn: process.env.SENTRY_DSN,
    environment: process.env.SENTRY_ENVIRONMENT || process.env.NODE_ENV,
    tracesSampleRate: Number(process.env.SENTRY_TRACES_SAMPLE_RATE ?? 0),
    // Collect no personal data: no user info, cookies, query strings or bodies.
    dataCollection: { userInfo: false, cookies: false, urlQueryParams: false, httpBodies: [] },
    beforeSend: (event) => scrubEvent(event),
  });
}

export async function onRequestError(...args: Parameters<typeof captureRequestError>) {
  if (!process.env.SENTRY_DSN) return;
  const Sentry = await import('@sentry/nextjs');
  Sentry.captureRequestError(...args);
}
