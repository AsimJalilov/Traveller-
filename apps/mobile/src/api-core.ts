/** Typed client for the web app's `/api/v1`. No React Native imports, so it is unit-tested in Node. */

export type VisaType = 'visa_free' | 'visa_on_arrival' | 'evisa' | 'eta' | 'visa_required';
export type VisaFilter = 'visa_free' | 'easy' | 'all';
export const VISA_FILTERS: readonly VisaFilter[] = ['visa_free', 'easy', 'all'];

export type Freshness =
  | { status: 'fresh'; ageDays: number; daysUntilStale: number }
  | { status: 'needs_review'; ageDays: number };

export interface Destination {
  code: string;
  slug: string;
  name: string;
  flag: string;
  type: VisaType;
  maxStayDays: number | null;
  freshness: Freshness;
  sourceUrl: string;
  evisaUrl: string | null;
}

export interface CountryDetail {
  code: string;
  slug: string;
  flag: string;
  name: string;
  passport: string;
  rule: {
    type: VisaType;
    maxStayDays: number | null;
    notes: string | null;
    sourceUrl: string;
    evisaUrl: string | null;
    lastVerifiedAt: string;
    stale: boolean;
  } | null;
  guide: {
    currency: string;
    avgDailyBudget: number;
    safety: number;
    language: string;
    plugType: string;
    tips: string[];
    lastVerifiedAt: string;
    sourceUrl: string;
    stale: boolean;
  } | null;
}

export interface Me {
  id: string;
  email: string;
  displayName: string | null;
  passportCountryCode: string;
  homeAirport: string | null;
  locale: string | null;
  premium: boolean;
}

export interface ApiConfig {
  apiVersion: number;
  auth:
    { mode: 'dev' } | { mode: 'supabase'; url: string; publishableKey: string } | { mode: string };
  locales: string[];
  passports: string[];
}

export class ApiError extends Error {
  constructor(
    readonly code: string,
    readonly status: number,
    readonly fields?: string[],
    /** Field → error code, for the alert and reminder forms. */
    readonly errors?: Record<string, string>,
  ) {
    super(code);
    this.name = 'ApiError';
  }
}

type Fetch = (url: string, init?: RequestInit) => Promise<Response>;

export function createApi(opts: {
  baseUrl: string;
  getToken: () => Promise<string | null>;
  fetch?: Fetch;
}) {
  const doFetch: Fetch = opts.fetch ?? ((u, i) => fetch(u, i));
  const base = opts.baseUrl.replace(/\/+$/, '');

  async function call<T>(
    path: string,
    init: RequestInit & { auth?: boolean; optionalAuth?: boolean } = {},
  ): Promise<T> {
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (init.body) headers['Content-Type'] = 'application/json';
    if (init.auth) {
      const token = await opts.getToken();
      if (token) headers.Authorization = `Bearer ${token}`;
      else if (!init.optionalAuth) throw new ApiError('unauthorized', 401);
    }
    let res: Response;
    try {
      res = await doFetch(`${base}/api/v1${path}`, { ...init, headers });
    } catch {
      throw new ApiError('network', 0);
    }
    const body = (await res.json().catch(() => null)) as
      (T & { error?: string; fields?: string[]; errors?: Record<string, string> }) | null;
    if (res.status === 204) return null as T;
    if (!res.ok || body === null) {
      throw new ApiError(body?.error ?? 'http_error', res.status, body?.fields, body?.errors);
    }
    return body;
  }

  const q = (p: Record<string, string>) => new URLSearchParams(p).toString();

  return {
    raw: call,
    config: () => call<ApiConfig>('/config'),
    devSignIn: (email: string) =>
      call<{ token: string }>('/auth/dev', { method: 'POST', body: JSON.stringify({ email }) }),
    destinations: (passport: string, locale: string, filter: VisaFilter) =>
      call<{ passport: string; locale: string; items: Destination[] }>(
        `/destinations?${q({ passport, locale, filter })}`,
      ),
    country: (slug: string, passport: string, locale: string) =>
      call<CountryDetail>(`/countries/${encodeURIComponent(slug)}?${q({ passport, locale })}`),
    me: () => call<Me>('/me', { auth: true }),
    updateMe: (
      patch: Partial<Pick<Me, 'displayName' | 'passportCountryCode' | 'homeAirport' | 'locale'>>,
    ) => call<Me>('/me', { method: 'PATCH', body: JSON.stringify(patch), auth: true }),
  };
}

export type Api = ReturnType<typeof createApi>;

export type Channel = 'telegram' | 'push' | 'email';
export type Reach = Record<Channel, boolean>;

export interface ChecklistSummary {
  destinationCode: string;
  slug: string;
  name: string;
  itemCount: number;
  progress: { requiredTotal: number; requiredDone: number; total: number; done: number } | null;
  freshness: Freshness;
}

export interface Checklist {
  id: string;
  destinationCode: string;
  slug: string;
  name: string;
  flag: string;
  intro: string | null;
  sourceUrl: string;
  appointmentUrl: string | null;
  appointmentProvider: string | null;
  waitlistInfo: string | null;
  lastVerifiedAt: string;
  freshness: Freshness;
  items: { id: string; label: string; description: string | null; required: boolean }[];
  checked: string[];
}

export interface Alert {
  id: string;
  origin: string;
  destination: string;
  countryCode: string | null;
  departFrom: string;
  departTo: string;
  nights: number;
  maxPriceCents: number;
  currency: string;
  dropPercent: number | null;
  channels: Channel[];
  active: boolean;
  lastCheckedAt: string | null;
  lastPriceCents: number | null;
  lowestPriceCents: number | null;
  lastNotifiedAt: string | null;
}

export interface AlertDetail extends Alert {
  history: {
    priceCents: number | null;
    capturedAt: string;
    departDate: string | null;
    returnDate: string | null;
  }[];
}

export interface AlertOptions {
  origin: string;
  destinations: { code: string; airport: string; name: string; flag: string }[];
  channels: Reach;
  dropPercentOptions: number[];
  maxActiveAlerts: number;
}

export interface NewAlert {
  origin: string;
  destination: string;
  departFrom: string;
  departTo: string;
  nights: number;
  maxPrice: number;
  dropPercent: number | null;
  channels: Channel[];
}

export interface Reminder {
  id: string;
  destinationCode: string;
  daysOfWeek: number[];
  timeOfDay: string;
  timezone: string;
  channels: Channel[];
  active: boolean;
  nextRunAt: string | null;
  lastSentAt: string | null;
}

export interface NewReminder {
  destinationCode: string;
  daysOfWeek: number[];
  timeOfDay: string;
  timezone: string;
  channels: Channel[];
}

/** Endpoints added in 10b; split out to keep createApi readable. */
export function createFeatureApi(base: Api['raw']) {
  const json = (method: string, body: unknown) => ({
    method,
    body: JSON.stringify(body),
    auth: true,
  });
  return {
    checklists: (passport: string, locale: string) =>
      base<{ passport: string; items: ChecklistSummary[] }>(
        `/visa?${new URLSearchParams({ passport, locale })}`,
        { auth: true, optionalAuth: true },
      ),
    checklist: (slug: string, passport: string, locale: string) =>
      base<Checklist>(
        `/visa/${encodeURIComponent(slug)}?${new URLSearchParams({ passport, locale })}`,
        {
          auth: true,
          optionalAuth: true,
        },
      ),
    tick: (itemId: string, checked: boolean) =>
      base<{ checked: boolean }>(
        `/visa/items/${encodeURIComponent(itemId)}`,
        json('PUT', { checked }),
      ),
    alerts: () => base<{ items: Alert[] }>('/alerts', { auth: true }),
    alert: (id: string) => base<AlertDetail>(`/alerts/${encodeURIComponent(id)}`, { auth: true }),
    alertOptions: (locale: string) =>
      base<AlertOptions>(`/alerts/options?${new URLSearchParams({ locale })}`, { auth: true }),
    createAlert: (a: NewAlert) => base<Alert>('/alerts', json('POST', a)),
    setAlertActive: (id: string, active: boolean) =>
      base<Alert>(`/alerts/${encodeURIComponent(id)}`, json('PATCH', { active })),
    deleteAlert: (id: string) =>
      base<null>(`/alerts/${encodeURIComponent(id)}`, { method: 'DELETE', auth: true }),
    reminders: () =>
      base<{ items: Reminder[]; channels: Reach; timezones: string[]; maxReminders: number }>(
        '/reminders',
        {
          auth: true,
        },
      ),
    createReminder: (r: NewReminder) => base<Reminder>('/reminders', json('POST', r)),
    setReminderActive: (id: string, active: boolean) =>
      base<Reminder>(`/reminders/${encodeURIComponent(id)}`, json('PATCH', { active })),
    deleteReminder: (id: string) =>
      base<null>(`/reminders/${encodeURIComponent(id)}`, { method: 'DELETE', auth: true }),
    registerDevice: (token: string) =>
      base<{ registered: boolean }>('/devices', json('POST', { token })),
    unregisterDevice: (token: string) => base<null>('/devices', json('DELETE', { token })),
  };
}

/**
 * Where a notification should open in the app. Notifications carry web links
 * (`https://site/az/alerts/123`); only known sections are mapped, anything else is ignored.
 */
export function appRouteForUrl(url: unknown): string | null {
  if (typeof url !== 'string') return null;
  let path: string;
  try {
    path = new URL(url, 'https://app.invalid').pathname;
  } catch {
    return null;
  }
  const parts = path.split('/').filter(Boolean);
  if (/^(az|en|ru|tr)$/.test(parts[0] ?? '')) parts.shift();
  const safe = (s: string | undefined) => (s && /^[A-Za-z0-9_-]{1,64}$/.test(s) ? s : null);
  const [section, id] = parts;
  if (section === 'alerts') return safe(id) ? `/alerts/${id}` : '/alerts';
  if (section === 'reminders') return '/reminders';
  if (section === 'visa') return safe(id) ? `/visa/${id}` : '/visa';
  if (section === 'country' && safe(id)) return `/country/${id}`;
  return null;
}

/** Message key under `mobile.common` for an error the user should see. */
export function errorMessageKey(e: unknown): 'networkError' | 'rateLimited' | null {
  if (!(e instanceof ApiError)) return 'networkError';
  if (e.code === 'rate_limited') return 'rateLimited';
  if (e.status === 0 || e.status >= 500) return 'networkError';
  return null;
}
