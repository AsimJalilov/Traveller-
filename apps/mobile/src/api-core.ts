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

  async function call<T>(path: string, init: RequestInit & { auth?: boolean } = {}): Promise<T> {
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (init.body) headers['Content-Type'] = 'application/json';
    if (init.auth) {
      const token = await opts.getToken();
      if (!token) throw new ApiError('unauthorized', 401);
      headers.Authorization = `Bearer ${token}`;
    }
    let res: Response;
    try {
      res = await doFetch(`${base}/api/v1${path}`, { ...init, headers });
    } catch {
      throw new ApiError('network', 0);
    }
    const body = (await res.json().catch(() => null)) as
      (T & { error?: string; fields?: string[] }) | null;
    if (!res.ok || body === null) {
      throw new ApiError(body?.error ?? 'http_error', res.status, body?.fields);
    }
    return body;
  }

  const q = (p: Record<string, string>) => new URLSearchParams(p).toString();

  return {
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

/** Message key under `mobile.common` for an error the user should see. */
export function errorMessageKey(e: unknown): 'networkError' | 'rateLimited' | null {
  if (!(e instanceof ApiError)) return 'networkError';
  if (e.code === 'rate_limited') return 'rateLimited';
  if (e.status === 0 || e.status >= 500) return 'networkError';
  return null;
}
