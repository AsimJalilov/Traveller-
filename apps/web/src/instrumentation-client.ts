// Browser error tracking — loaded only when NEXT_PUBLIC_SENTRY_DSN is set at build time.
const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN;

if (dsn) {
  void Promise.all([import('@sentry/nextjs'), import('@travelapp/core')]).then(
    ([Sentry, { scrubEvent }]) => {
      Sentry.init({
        dsn,
        environment: process.env.NODE_ENV,
        tracesSampleRate: 0,
        // Collect no personal data: no user info, cookies, query strings or bodies.
        dataCollection: { userInfo: false, cookies: false, urlQueryParams: false, httpBodies: [] },
        beforeSend: (event) => scrubEvent(event),
      });
    },
  );
}
