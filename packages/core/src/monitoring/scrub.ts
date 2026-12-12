/**
 * Removes personal data from error-tracking events before they leave the server or browser.
 * Kept SDK-agnostic (structural types) so core doesn't depend on Sentry.
 */

const EMAIL = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
// Long digit runs (phone numbers, Telegram chat ids) and our one-time link tokens.
const DIGITS = /\b\d{7,}\b/g;
const SECRET_PARAM = /([?&](?:token|code|key|secret|access_token|refresh_token)=)[^&#\s]+/gi;

export function scrubText(text: string): string {
  return text
    .replace(EMAIL, '[email]')
    .replace(SECRET_PARAM, '$1[redacted]')
    .replace(DIGITS, '[number]');
}

interface Exception {
  value?: string;
}
interface Breadcrumb {
  message?: string;
  data?: Record<string, unknown>;
}
export interface ScrubbableEvent {
  message?: string;
  user?: { id?: string | number; [k: string]: unknown };
  request?: {
    url?: string;
    query_string?: unknown;
    cookies?: unknown;
    headers?: Record<string, string>;
    data?: unknown;
  };
  exception?: { values?: Exception[] };
  breadcrumbs?: Breadcrumb[];
  extra?: Record<string, unknown>;
}

const KEEP_HEADERS = new Set(['user-agent', 'accept-language', 'referer']);

export function scrubEvent<T extends ScrubbableEvent>(event: T): T {
  if (event.message) event.message = scrubText(event.message);
  // Keep only an opaque id (never e-mail, IP or username).
  if (event.user) event.user = event.user.id !== undefined ? { id: event.user.id } : {};
  if (event.request) {
    delete event.request.cookies;
    delete event.request.data;
    delete event.request.query_string;
    if (event.request.url) event.request.url = scrubText(event.request.url.split('?')[0] ?? '');
    if (event.request.headers) {
      event.request.headers = Object.fromEntries(
        Object.entries(event.request.headers).filter(([k]) => KEEP_HEADERS.has(k.toLowerCase())),
      );
      if (event.request.headers.referer)
        event.request.headers.referer = scrubText(
          event.request.headers.referer.split('?')[0] ?? '',
        );
    }
  }
  for (const ex of event.exception?.values ?? []) if (ex.value) ex.value = scrubText(ex.value);
  for (const b of event.breadcrumbs ?? []) {
    if (b.message) b.message = scrubText(b.message);
    delete b.data;
  }
  delete event.extra;
  return event;
}
