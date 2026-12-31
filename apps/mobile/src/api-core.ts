/** Typed client for the web app's `/api/v1`. No React Native imports, so it is unit-tested in Node. */

export type VisaType = 'visa_free' | 'visa_on_arrival' | 'evisa' | 'eta' | 'visa_required';
export type VisaFilter = 'visa_free' | 'easy' | 'all';
export const VISA_FILTERS: readonly VisaFilter[] = ['visa_free', 'easy', 'all'];

export type Freshness =
  | { status: 'fresh'; ageDays: number; daysUntilStale: number }
  | { status: 'needs_review'; ageDays: number };

/** Entry with a valid visa of another country (codes: SCHENGEN, US, GB, CA, …). */
export interface AltEntry {
  visas: string[];
  maxStayDays: number | null;
  /** Already in the requested language. */
  conditions: string | null;
}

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
  altEntry: AltEntry | null;
}

/** Passport validity rule (admin-verified only; never verification data). */
export interface PassportRule {
  basis: 'arrival' | 'departure';
  extraMonths: number;
  blankPages: number | null;
  idCardAccepted: boolean;
  sourceUrl: string;
}

export type CountryPassportStatus = 'no_expiry' | 'expired' | 'no_rule' | 'blocked' | 'soon' | 'ok';
export type TripPassportStatus =
  'no_expiry' | 'expired' | 'ends_during_trip' | 'no_rule' | 'fails' | 'tight' | 'ok';

export interface TripPassportCheck {
  status: TripPassportStatus;
  requiredUntil: string | null;
  idCardOk: boolean;
  marginDays: number | null;
  /** The owner's own expiry date (YYYY-MM-DD) or null. */
  expiresOn: string | null;
  rule: PassportRule | null;
}

export interface PassportListRow {
  code: string;
  slug: string | null;
  name: string;
  flag: string;
  basis: 'arrival' | 'departure';
  extraMonths: number;
  latestDay: string;
  idCardAccepted: boolean;
  schengen: boolean;
}

/** `GET /passport-check` (Pasportum). */
export interface PassportOverview {
  expiresOn: string | null;
  countryCode: string;
  remindExpiry: boolean;
  status: 'no_expiry' | 'expired' | 'blocked' | 'ok';
  monthsLeft: number;
  blocked: PassportListRow[];
  soon: PassportListRow[];
  ruleCount: number;
  noRuleCount: number;
}

export interface CountryDetail {
  code: string;
  /** Passport validity rule (verified only), null when none. */
  passportRule?: PassportRule | null;
  /** Signed in with the same passport: the check for this country. */
  passportCheck?: {
    status: CountryPassportStatus;
    latestDay: string | null;
    idCardOk: boolean;
  } | null;
  /** Səyahət xəritəm switch; null when signed out, switched off or the home country. */
  travelMap?: { visited: boolean; days: number | null } | null;
  /** A visa / entry checklist exists for this passport. */
  hasChecklist: boolean;
  slug: string;
  flag: string;
  name: string;
  passport: string;
  /** Arrival airport for the fare calendar (null: no calendar for this country). */
  airport?: string | null;
  rule: {
    type: VisaType;
    maxStayDays: number | null;
    notes: string | null;
    sourceUrl: string;
    evisaUrl: string | null;
    lastVerifiedAt: string;
    stale: boolean;
    altEntry: AltEntry | null;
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
    /** Budget-style day per person in the user's currency (guests: AZN). */
    /** `formatted` comes from the server (Hermes lacks az number formats). */
    dailyBudget: { cents: number; currency: string; formatted: string };
  } | null;
}

export interface Me {
  id: string;
  email: string;
  displayName: string | null;
  passportCountryCode: string;
  /** Only the expiry date is stored (encrypted); never a passport number. */
  passport?: { countryCode: string; expiresOn: string | null; remindExpiry: boolean };
  homeAirport: string | null;
  locale: string | null;
  /** Price display currency: AZN | USD | EUR. */
  currency: string;
  premium: boolean;
  /** SHA-256 of the user id: offline packs on this phone must carry the same key. */
  offlineKey?: string;
}

export interface ApiConfig {
  apiVersion: number;
  auth:
    { mode: 'dev' } | { mode: 'supabase'; url: string; publishableKey: string } | { mode: string };
  locales: string[];
  passports: string[];
  /** Missing on older servers: treat as off. */
  features?: { liveRoutes?: boolean };
  /** Endirim kodları; missing on older servers: treat as off. */
  discountCodesEnabled?: boolean;
  travelTipsEnabled?: boolean;
  holidaysEnabled?: boolean;
  /** "Ən ucuz vaxt"; missing on older servers: treat as off. */
  bestTimeEnabled?: boolean;
  /** Səyahət xəritəm; missing on older servers: treat as off. */
  travelMapEnabled?: boolean;
  /** Tranzit viza yoxlaması; missing on older servers: treat as off. */
  transitCheckEnabled?: boolean;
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
    /** Absolute API URL (for downloads that bypass `call`, e.g. the card PNG). */
    url: (path: string) => `${base}/api/v1${path}`,
    /** Bearer header for those downloads; empty when signed out. */
    authHeaders: async (): Promise<Record<string, string>> => {
      const token = await opts.getToken();
      return token ? { Authorization: `Bearer ${token}` } : {};
    },
    config: () => call<ApiConfig>('/config'),
    devSignIn: (email: string) =>
      call<{ token: string }>('/auth/dev', { method: 'POST', body: JSON.stringify({ email }) }),
    destinations: (passport: string, locale: string, filter: VisaFilter) =>
      call<{ passport: string; locale: string; items: Destination[] }>(
        `/destinations?${q({ passport, locale, filter })}`,
      ),
    country: (slug: string, passport: string, locale: string) =>
      call<CountryDetail>(`/countries/${encodeURIComponent(slug)}?${q({ passport, locale })}`, {
        auth: true,
        optionalAuth: true,
      }),
    me: () => call<Me>('/me', { auth: true }),
    updateMe: (
      patch: Partial<
        Pick<Me, 'displayName' | 'passportCountryCode' | 'homeAirport' | 'locale' | 'currency'>
      > & { passportExpiresOn?: string | null; remindPassportExpiry?: boolean },
    ) => call<Me>('/me', { method: 'PATCH', body: JSON.stringify(patch), auth: true }),
    passportCheck: (locale: string) =>
      call<PassportOverview>(`/passport-check?${q({ locale })}`, { auth: true }),
    deleteMe: (confirm: string) =>
      call<null>('/me', { method: 'DELETE', body: JSON.stringify({ confirm }), auth: true }),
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
  /** Entry rule for this passport; null when none is stored. */
  visaType: VisaType | null;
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
  /** The user's display currency; all *Cents fields are in it. */
  currency: string;
  dropPercent: number | null;
  notifyRise: boolean;
  channels: Channel[];
  active: boolean;
  lastCheckedAt: string | null;
  lastPriceCents: number | null;
  lowestPriceCents: number | null;
  lastNotifiedAt: string | null;
  /** List only: latest price vs the usual price of the earlier checks. */
  trend?: { typicalCents: number; percent: number; direction: 'down' | 'up' | 'flat' } | null;
  /** List only: departure day of the cheapest option at the latest check. */
  cheapestDepartDate?: string | null;
  /** List only: the destination's visa rule for the user's passport. */
  visaType?: VisaType | null;
  /** List only: destination country name in the request language. */
  destinationName?: string | null;
  /** "Tell me when it's a good time to buy" (any plan, off by default). */
  notifyBuyAdvice?: boolean;
  /** "When to buy"; null when there is nothing to show (departure passed). */
  buyAdvice?: BuyAdvice | null;
  /** The advice could not be worked out (show an error line, the rest still works). */
  buyAdviceError?: boolean;
  /** Detail only: at least one of the alert's channels is connected. */
  hasChannel?: boolean;
}

export type BuyAdviceState = 'buy' | 'wait' | 'normal' | 'unknown';

/** "When to buy" (Bilet alma vaxtı): texts are formatted by the server in the request language. */
export interface BuyAdvice {
  state: BuyAdviceState;
  reasons: { code: string; params: Record<string, string | number> }[];
  points: number;
  lastCheckedAt: string | null;
  percentVsUsual: number | null;
  daysToDeparture: number;
  display: { label: string; reasons: string[]; footnote: string; disclaimer: string };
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
  /** Currency the target price is typed in. */
  currency: string;
  maxActiveAlerts: number;
}

export interface NewAlert {
  origin: string;
  destination: string;
  departFrom: string;
  departTo: string;
  nights: number;
  /** In AlertOptions.currency. */
  maxPrice: number;
  dropPercent: number | null;
  notifyRise: boolean;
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
    alerts: (locale?: string) =>
      base<{ items: Alert[] }>(locale ? `/alerts?${new URLSearchParams({ locale })}` : '/alerts', {
        auth: true,
      }),
    alert: (id: string, locale?: string) =>
      base<AlertDetail>(
        `/alerts/${encodeURIComponent(id)}${locale ? `?${new URLSearchParams({ locale })}` : ''}`,
        { auth: true },
      ),
    alertOptions: (locale: string) =>
      base<AlertOptions>(`/alerts/options?${new URLSearchParams({ locale })}`, { auth: true }),
    createAlert: (a: NewAlert) => base<Alert>('/alerts', json('POST', a)),
    setAlertActive: (id: string, active: boolean) =>
      base<Alert>(`/alerts/${encodeURIComponent(id)}`, json('PATCH', { active })),
    setAlertBuyAdvice: (id: string, notifyBuyAdvice: boolean, locale?: string) =>
      base<Alert>(
        `/alerts/${encodeURIComponent(id)}${locale ? `?${new URLSearchParams({ locale })}` : ''}`,
        json('PATCH', { notifyBuyAdvice }),
      ),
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
  if (section === 'passport') return '/passport';
  if (section === 'holidays') return safe(id) ? `/holidays/${id}` : '/holidays';
  if (section === 'trips') {
    if (safe(id) && id !== 'new' && parts[2] === 'expenses') return `/trips/${id}/expenses`;
    return safe(id) && id !== 'new' ? `/trips/${id}` : '/trips';
  }
  if (section === 'expenses' && id === 'join') {
    const token = safe(parts[2]);
    return token ? `/expenses/join?token=${token}` : '/expenses/join';
  }
  if (section === 'visa') return safe(id) ? `/visa/${id}` : '/visa';
  if (section === 'country' && safe(id)) return `/country/${id}`;
  if (section === 'compensation' && id === 'claims') {
    const claimId = safe(parts[2]);
    return claimId ? `/claims/${claimId}` : '/claims';
  }
  if (section === 'buddy') {
    if (id === 'plans' && safe(parts[2]) && parts[3] === 'expenses')
      return `/buddy/plans/${parts[2]}/expenses`;
    if (id === 'plans' && safe(parts[2])) return `/buddy/plans/${parts[2]}`;
    if (id === 'chat' && safe(parts[2])) return `/buddy/chat/${parts[2]}`;
    if (id === 'members' && safe(parts[2])) return `/buddy/members/${parts[2]}`;
    return '/buddy';
  }
  return null;
}

/** An in-app path to return to (`/calendar?…`); anything else (URLs, `//host`) is refused. */
export function safeAppPath(next: unknown): string | null {
  if (typeof next !== 'string' || !next.startsWith('/') || next.startsWith('//')) return null;
  if (next.length > 300 || /[\s\\]/.test(next)) return null;
  return next;
}

/** App path of the fare calendar with its query (sign-in `next`, entry buttons). */
export function calendarAppPath(q: {
  origin?: string;
  destination?: string;
  month?: string;
  nights?: string | number;
  asked?: string | number;
}): string {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(q)) if (v !== undefined && v !== '') p.set(k, String(v));
  const qs = p.toString();
  return qs ? `/calendar?${qs}` : '/calendar';
}

/** Message key under `mobile.common` for an error the user should see. */
export function errorMessageKey(e: unknown): 'networkError' | 'rateLimited' | null {
  if (!(e instanceof ApiError)) return 'networkError';
  if (e.code === 'rate_limited') return 'rateLimited';
  if (e.status === 0 || e.status >= 500) return 'networkError';
  return null;
}

// ---------- 10c: search, claims, travel buddy ----------

export interface SearchQuery {
  origin: string;
  departDate: string;
  returnDate: string;
  flexDays: string;
  budget: string;
  travelers: string;
  visa: VisaFilter;
}

export interface TripResult {
  destinationCode: string;
  name: string;
  flag: string;
  slug: string | null;
  stale: boolean;
  visaType: VisaType;
  maxStayDays: number | null;
  departDate: string;
  returnDate: string;
  nights: number;
  transfers: number;
  flightTotalCents: number;
  hotelTotalCents: number;
  totalCents: number;
  perPersonCents: number;
  withinBudget: boolean;
  exceedsMaxStay: boolean;
  flightUrl: string;
  hotelUrl: string;
  /**
   * Tranzit (flights with transfers; null otherwise / older servers): `chip` only for visa /
   * ETA / conditional / unknown (never green on cards), checker prefill airports.
   */
  transit?: {
    verdict: 'visa_required' | 'eta_required' | 'conditional' | 'unknown' | 'ok' | null;
    chip: string | null;
    airports: string[];
    /** Destination airport of the search (checker prefill). */
    to: string;
    checkerPath: string;
  } | null;
}

export interface SearchResult {
  passport: string;
  currency: string;
  budgetCents: number;
  travelers: number;
  isMock: boolean;
  partial: boolean;
  checked: number;
  options: TripResult[];
}

/** One weekend trip card (`GET /weekend-trips`): 1 traveller, Fri → Sun, visa-free. */
export interface WeekendTrip {
  destinationCode: string;
  name: string;
  flag: string;
  slug: string | null;
  visaType: VisaType;
  departDate: string;
  returnDate: string;
  nights: number;
  transfers: number;
  flightTotalCents: number;
  hotelTotalCents: number;
  totalCents: number;
  flightUrl: string;
  hotelUrl: string;
}

export type TravelStyle = 'budget' | 'standard' | 'comfort';
/** Always shown in this order. */
export const TRAVEL_STYLES: readonly TravelStyle[] = ['budget', 'standard', 'comfort'];

export interface EstimateQuery {
  days: number;
  travelers: number;
  style: TravelStyle;
  startDate: string;
  /** Own daily cost per person (user currency); only used for countries without a guide. */
  dailyCustom?: string;
}

/** True when a typed daily cost is a positive amount with up to 2 decimals ("35", "12,5"). */
export function isValidDailyInput(v: string): boolean {
  const s = v.trim();
  return /^\d{1,6}([.,]\d{1,2})?$/.test(s) && Number(s.replace(',', '.')) > 0;
}

/** Texts formatted by the server (Hermes has no az locale data). */
export interface EstimateDisplay {
  range: string;
  totalLabel: string;
  total: string;
  perPerson: string;
  flightLabel: string;
  flight: string | null;
  hotelLabel: string;
  hotelDetail: string;
  hotelDetailA11y: string;
  hotel: string | null;
  dailyLabel: string;
  daily: string | null;
}

/** Budget calculator result (`GET /countries/:slug/estimate`), amounts in `currency`. */
export interface TripEstimate {
  currency: string;
  isMock: boolean;
  origin: string;
  passport: string;
  style: TravelStyle;
  factor: number;
  /** Daily-cost factor of every style (owner-set). */
  factors: Record<TravelStyle, number>;
  days: number;
  travelers: number;
  startDate: string;
  endDate: string;
  nights: number;
  flight: { totalCents: number; transfers: number; href: string } | null;
  hotel: {
    totalCents: number;
    name: string;
    stars: number | null;
    tier: 'cheapest' | 'stars' | 'price_position';
    href: string;
  } | null;
  /** Null: the country has no guide and no own daily cost was sent. */
  dailyCents: number | null;
  dailySource: 'guide' | 'custom' | null;
  totalCents: number;
  perPersonCents: number;
  missing: ('flight' | 'hotel' | 'daily')[];
  failed: ('flight' | 'hotel')[];
  display: EstimateDisplay;
  visa: { type: VisaType | null; visaFree: boolean; feeIncluded: false };
  visaType: VisaType | null;
  visaFree: boolean;
  visaFeeIncluded: false;
  estimate: true;
  searchHref: string;
}

/** Bayram təqvimi: one published rest span (GET /holidays). */
export type HolidayKind =
  'new_year' | 'novruz' | 'ramazan' | 'qurban' | 'independence' | 'victory' | 'other';
export const HOLIDAY_KINDS: readonly HolidayKind[] = [
  'new_year',
  'novruz',
  'ramazan',
  'qurban',
  'independence',
  'victory',
  'other',
];
export type HolidayDealStatus = 'ok' | 'short' | 'ongoing' | 'past' | 'beyond';
export interface HolidayPeriod {
  id: string;
  year: number;
  kind: HolidayKind;
  lunar: boolean;
  name: string;
  restStart: string;
  restEnd: string;
  days: { date: string; type: 'holiday' | 'transferred' | 'weekend' }[];
  workingSaturdays: string[];
  spanDays: number;
  daysUntil: number;
  dealStatus: HolidayDealStatus;
}
export type HolidayVisaFilter = 'all' | 'free' | 'easy' | 'required';
export interface HolidayTrip extends WeekendTrip {
  group: 'free' | 'easy' | 'required';
  lead: { ok: boolean; daysLeft: number; typicalProcessingDays: number | null } | null;
  guidePath: string | null;
}
export interface HolidayTripsResult {
  periodId: string;
  origin: string;
  currency: string;
  isMock: boolean;
  restStart: string;
  restEnd: string;
  visa: HolidayVisaFilter;
  counts: { free: number; easy: number; required: number };
  trips: (HolidayTrip & { visa: { type: VisaType; label: string } })[];
}
export interface HolidayReminderSettings {
  enabled: boolean;
  kinds: HolidayKind[];
  hasChannel: boolean;
}

export interface WeekendTripsResult {
  origin: string;
  passport: string;
  currency: string;
  isMock: boolean;
  weekends: { departDate: string; returnDate: string; options: WeekendTrip[] }[];
}

export type ClaimStatus =
  | 'draft'
  | 'signed'
  | 'needs_contact'
  | 'submitted'
  | 'airline_replied'
  | 'paid'
  | 'payout_sent'
  | 'rejected'
  | 'escalated'
  | 'withdrawn';

export interface ClaimSummary {
  id: string;
  status: ClaimStatus;
  flightNumber: string;
  flightDate: string;
  fromIata: string;
  toIata: string;
  amountClaimed: number;
  currency: string;
  payoutMinor: number | null;
}

export interface ClaimDetail extends ClaimSummary {
  regime: string;
  feePercent: number;
  receivedMinor: number | null;
  feeMinor: number | null;
  passengerName: string;
  bookingRef: string | null;
  payoutIban: string | null;
  signedAt: string | null;
  submittedAt: string | null;
  events: { status: ClaimStatus; note: string | null; createdAt: string }[];
}

export type JoinStatus = 'pending' | 'accepted' | 'declined' | 'cancelled';
export type PlanStatus = 'open' | 'full' | 'closed' | 'cancelled';
export interface RatingSummary {
  average: number;
  count: number;
}
export interface Member {
  id: string;
  displayName: string | null;
  memberSince?: string;
  rating?: RatingSummary | null;
}
export interface Contact {
  displayName: string | null;
  email: string | null;
  phone: string | null;
}

export interface PlanCard {
  id: string;
  destinationCode: string;
  city: string | null;
  startDate: string;
  endDate: string;
  spots: number;
  spotsLeft: number;
  budgetUsd: number | null;
  status: PlanStatus;
  owner: Member;
}

export interface PlanDetail extends PlanCard {
  description: string;
  hidden: boolean;
  isOwner: boolean;
  myRequest: { id: string; status: JoinStatus; message: string } | null;
  joinVerdict: 'ok' | 'own' | 'closed' | 'past' | 'already';
  ownerContact: Contact | null;
  requests: {
    id: string;
    status: JoinStatus;
    message: string;
    createdAt: string;
    requester: Member;
    contact: Contact | null;
  }[];
  /** Companions this viewer may rate now. */
  rateable: { id: string; displayName: string | null }[];
}

export type ChatRisk = 'money' | 'documents' | 'offPlatform';
export interface ChatSummary {
  requestId: string;
  planId: string;
  destinationCode: string;
  city: string | null;
  other: { id: string; displayName: string | null };
  lastAt: string;
  unread: number;
}
export interface Conversation {
  requestId: string;
  access: 'open' | 'readOnly';
  plan: {
    id: string;
    destinationCode: string;
    city: string | null;
    startDate: string;
    endDate: string;
  };
  other: { id: string; displayName: string | null };
  messages: { id: string; mine: boolean; body: string; createdAt: string; risks: ChatRisk[] }[];
}
export interface MemberProfile {
  id: string;
  displayName: string | null;
  memberSince: string;
  verified: boolean;
  plans: number;
  rating: RatingSummary | null;
  reviews: {
    stars: number;
    comment: string | null;
    createdAt: string;
    raterName: string | null;
    destinationCode: string;
  }[];
}

export interface BuddyStatus {
  verified: boolean;
  missing: ('email' | 'phone' | 'identity' | 'age')[];
  suspended: boolean;
  hasName: boolean;
}

export interface NewPlan {
  destinationCode: string;
  city: string;
  startDate: string;
  endDate: string;
  spots: number;
  budgetUsd: string;
  description: string;
}

export interface MinePlans {
  plans: {
    id: string;
    destinationCode: string;
    city: string | null;
    startDate: string;
    endDate: string;
    status: PlanStatus;
    pending: number;
  }[];
  requests: {
    id: string;
    status: JoinStatus;
    planId: string;
    destinationCode: string;
    city: string | null;
    startDate: string;
    endDate: string;
    owner: Member;
  }[];
}

// ---------- Səfərlərim (My trips) ----------

export type TripCountdown =
  { kind: 'upcoming'; days: number } | { kind: 'today' } | { kind: 'ongoing' } | { kind: 'ended' };

/** A list row; `display` texts are formatted by the server. */
export interface TripSummary {
  id: string;
  destinationCode: string;
  name: string;
  flag: string;
  slug: string | null;
  startDate: string;
  endDate: string;
  nights: number;
  travelers: number;
  style: TravelStyle;
  countdown: TripCountdown;
  flightBought: boolean;
  hotelBooked: boolean;
  display: { range: string; nights: string; travelers: string; countdown: string };
  /** The owner's passport check for this trip (absent on older servers). */
  passportCheck?: TripPassportCheck;
}

export interface TripUsage {
  used: number;
  limit: number;
  premium: boolean;
  full: boolean;
}

export interface TripList {
  upcoming: TripSummary[];
  past: TripSummary[];
  usage: TripUsage;
  /** Səyahət xəritəm: ended trips waiting for an answer (missing on older servers). */
  travelMapPrompts?: {
    tripId: string;
    code: string;
    startDate: string;
    days: number;
    kind: 'add' | 'extend';
  }[];
}

/** Switches on the trip screen (each saves on its own). */
export interface TripSwitches {
  flightBought: boolean;
  hotelBooked: boolean;
  remindDeparture: boolean;
  remindPrice: boolean;
  /** Price update every 3 or 4 days. */
  priceEveryDays: number;
  remindChecklist: boolean;
  remindHotel: boolean;
  /** One "buy now" message when the advice turns to buy (any plan, off by default). */
  remindBuyAdvice: boolean;
}

export const TRIP_PRICE_DAYS: readonly number[] = [3, 4];
export const TRIP_NOTES_MAX = 1000;

export interface TripDetail extends TripSummary, TripSwitches {
  /** "When to buy" while the flight is not bought; null without a running price watch. */
  buyAdvice: BuyAdvice | null;
  buyAdviceError: boolean;
  priceWatchOn: boolean;
  /** "Ən ucuz vaxt" query while the flight is not bought; null when off. */
  bestTime?: { to: string; from: string; nights: number; travellers: number; style: string } | null;
  originAirport: string;
  days: number;
  notes: string | null;
  /** Absolute `/go` links (partner sites). */
  flightUrl: string | null;
  hotelUrl: string | null;
  savedFlightText: string | null;
  savedHotelText: string | null;
  searchHref: string;
  visa: { type: VisaType | null; visaFree: boolean };
  checklist: {
    id: string;
    slug: string;
    items: { id: string; label: string; description: string | null; required: boolean }[];
    checked: string[];
    progress: {
      done: number;
      total: number;
      requiredDone: number;
      requiredTotal: number;
      ready: boolean;
    } | null;
  } | null;
  esim: {
    isMock: boolean;
    plans: {
      id: string;
      dataGb: number | null;
      validityDays: number;
      price: string;
      bestValue: boolean;
      href: string;
    }[];
  } | null;
  budgetSkipped: boolean;
  estimate: Omit<
    TripEstimate,
    'passport' | 'factors' | 'visa' | 'visaType' | 'visaFree' | 'visaFeeIncluded'
  > | null;
  hasChannel: boolean;
  /** A verified visa insurance requirement applies to this trip. */
  insuranceRequired: boolean;
  /** Airport guide: user picks (codes only) and the published cards in journey order. */
  arrivalAirport: string | null;
  transitAirports: string[];
  airports: AirportCard[];
  transitPickable: boolean;
  arrivalChoice: boolean;
  arrivalOptions: string[];
  airportsError: boolean;
  /** Canlı uçuş bildirişləri summary for the "Uçuş statusu" row (absent on older servers). */
  flightAlerts?: { enabled: boolean; count: number; headline: string; attention: boolean };
  /** Tranzit row: only when the trip has connections (null otherwise / older servers). */
  transit?: {
    verdict: 'visa_required' | 'eta_required' | 'conditional' | 'unknown' | 'ok' | null;
    verdictText: string | null;
    chip: string | null;
    airports: string[];
    needsAck: boolean;
  } | null;
  /** Gün-gün plan row (older servers send none). */
  plan?: { count: number; text: string };
}

// ---------- airport guide ----------

export type AirportRole = 'departure' | 'transit' | 'arrival';
export type AirportTransportKind = 'metro' | 'rail' | 'bus' | 'shuttle' | 'taxi' | 'other';
export type AirportTransitStatus = 'airside_ok' | 'visa_required' | 'conditional';

export type AirportTransit =
  | { kind: 'unknown' }
  | {
      kind: AirportTransitStatus;
      conditions: string | null;
      maxHours: number | null;
      /** null when derived from a visa-free visa rule (no transit rule page). */
      sourceUrl: string | null;
    };

export interface AirportTransportRow {
  kind: AirportTransportKind;
  title: string;
  text: string | null;
  price: {
    min: number;
    max: number;
    currency: string;
    approx: true;
    approxUser?: { min: number; max: number; currency: string };
    text: string;
    userText: string | null;
  } | null;
  durationMin: number | null;
  officialUrl: string | null;
  sourceUrl: string;
}

/** One airport card (same shape in the trip API, the airport API and the pack). */
export interface AirportCard {
  code: string;
  role: AirportRole | null;
  name: string;
  city: string | null;
  countryCode: string;
  terminals: string | null;
  cityNote: string | null;
  officialUrl: string | null;
  transport: AirportTransportRow[];
  transportTotal: number;
  transit: AirportTransit;
}

/** A published airport for the change-airport picker (`GET /airports`). */
export interface PickableAirport {
  code: string;
  cityCode: string;
  countryCode: string;
  countryName: string;
  name: string;
  city: string;
}

/** `GET /airports/{iata}`: the full card plus the transit title for the viewer's passport. */
export interface AirportGuide extends AirportCard {
  countryName: string;
  passport: string;
  transitTitle: string;
}

/** One transit line of a live Google option (texts as Google gives them). */
export interface LiveTransitLine {
  kind: 'bus' | 'metro' | 'rail' | 'tram' | 'ferry' | 'other';
  vehicleName: string | null;
  shortName: string | null;
  name: string | null;
  headsign: string | null;
  color: string | null;
  textColor: string | null;
  agency: string | null;
  departureStop: string | null;
  arrivalStop: string | null;
  stopCount: number | null;
  departureTime: string | null;
  arrivalTime: string | null;
}

export interface LiveRouteOption {
  durationMin: number;
  durationText: string | null;
  distanceKm: number | null;
  walkMin: number;
  lines: LiveTransitLine[];
  fare: { text: string; amount: number | null; currency: string | null } | null;
}

/** `GET /airports/{iata}/routes`: live Google routes; `unavailable` → hide the block. */
export type LiveRoutes =
  | {
      status: 'ok' | 'empty';
      source: 'google' | 'mock';
      attribution: 'Google Maps';
      direction: 'to_city' | 'from_city';
      options: LiveRouteOption[];
      drive: { durationMin: number; distanceKm: number | null } | null;
      mapsUrl: string | null;
    }
  | { status: 'unavailable' };

export interface TripAirportPicks {
  arrivalAirport?: string | null;
  transitAirports?: string[];
}

/** What a weekend card or the calculator saves (partner links may be our `/go` links). */
export interface NewTrip {
  destinationCode: string;
  startDate: string;
  endDate: string;
  travelers: number;
  style: TravelStyle;
  originAirport?: string;
  flightUrl?: string | null;
  hotelUrl?: string | null;
  savedPriceCents?: number | null;
  savedHotelCents?: number | null;
  savedCurrency?: string | null;
}

/** Result of "Save trip": the trip id, or the plan limit (403 `trip_limit`). */
export type SaveTripOutcome =
  | { status: 'saved'; id: string }
  | { status: 'limit'; limit: number; premium: boolean }
  | { status: 'error'; error: unknown };

export async function saveTrip(
  create: (t: NewTrip) => Promise<{ id: string }>,
  trip: NewTrip,
  usage?: () => Promise<TripUsage>,
): Promise<SaveTripOutcome> {
  try {
    return { status: 'saved', id: (await create(trip)).id };
  } catch (error) {
    if (error instanceof ApiError && error.code === 'trip_limit') {
      const u = usage ? await usage().catch(() => null) : null;
      return { status: 'limit', limit: u?.limit ?? 3, premium: u?.premium ?? false };
    }
    return { status: 'error', error };
  }
}

// ---------- fare calendar ----------

/** Trip-length chips (nights) of the fare calendar; 7 by default. */
export const FARE_CALENDAR_NIGHTS: readonly number[] = [3, 5, 7, 10, 14];
export const FARE_CALENDAR_DEFAULT_NIGHTS = 7;

export type FareBand = 'cheap' | 'mid' | 'high';

export interface FareCalendarQuery {
  origin?: string;
  /** Airport (TBS) or its country (GE). */
  destination: string;
  month?: string;
  nights?: number;
}

/** One day cell (`GET /fare-calendar`); texts are formatted by the server. */
export interface FareCalendarCell {
  date: string;
  day: number;
  inMonth: boolean;
  past: boolean;
  band: FareBand | null;
  cheapest: boolean;
  /** Accessible name: "8 yanvar, 142 ₼, ucuz". */
  label: string;
  bandText: string | null;
  /** Published rest day (Bayram təqvimi). */
  holiday?: { id: string; short: string; name: string; line: string } | null;
  fare: {
    returnDate: string;
    priceCents: number;
    priceText: string;
    compactText: string;
    fromText: string;
    rangeText: string;
    detailText: string;
    airline: string | null;
    transfers: number;
    /** Partner link through the site's `/go` redirect. */
    flightUrl: string;
  } | null;
}

export interface FareCalendarResult {
  origin: string;
  destination: string;
  countryCode: string;
  countryName: string;
  flag: string;
  slug: string | null;
  visaType: VisaType | null;
  visaFree: boolean;
  month: string;
  nights: number;
  minMonth: string;
  maxMonth: string;
  currency: string;
  isMock: boolean;
  pricedDays: number;
  cheapestCents: number | null;
  monthLabel: string;
  weekdays: { short: string; long: string }[];
  nightsText: string;
  currencyNote: string;
  weeks: FareCalendarCell[][];
}

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

/** Prefill from the fare calendar (`?origin&destination&depart&nights&max`); bad values are ignored. */
export function alertPrefill(p: {
  origin?: string;
  destination?: string;
  depart?: string;
  nights?: string;
  max?: string;
}) {
  const nights = Number(p.nights);
  const max = Number(p.max);
  return {
    origin: p.origin && /^[A-Za-z]{3}$/.test(p.origin) ? p.origin.toUpperCase() : null,
    destination:
      p.destination && /^[A-Za-z]{2}$/.test(p.destination) ? p.destination.toUpperCase() : null,
    depart: p.depart && ISO_DAY.test(p.depart) ? p.depart : null,
    nights: FARE_CALENDAR_NIGHTS.includes(nights) ? nights : null,
    max: Number.isFinite(max) && max > 0 ? String(Math.ceil(max)) : null,
  };
}

/** The chip nearest to any trip length (search results with other lengths). */
export function nearestCalendarNights(nights: number): number {
  let best = FARE_CALENDAR_DEFAULT_NIGHTS;
  for (const n of FARE_CALENDAR_NIGHTS)
    if (Math.abs(n - nights) < Math.abs(best - nights)) best = n;
  return best;
}

/** "2027-01" + n months. */
export function shiftMonth(month: string, n: number): string {
  const [y, m] = month.split('-').map(Number) as [number, number];
  const total = y * 12 + (m - 1) + n;
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, '0')}`;
}

/** Priced days of the month for the list view, by price (then date) or by date. */
export function fareListRows(
  weeks: FareCalendarCell[][],
  sort: 'price' | 'date',
): FareCalendarCell[] {
  const days = weeks.flat().filter((c) => c.inMonth && c.fare);
  return days.sort((a, b) =>
    sort === 'price'
      ? (a.fare?.priceCents ?? 0) - (b.fare?.priceCents ?? 0) || a.date.localeCompare(b.date)
      : a.date.localeCompare(b.date),
  );
}

// ---------- Insurance comparison and tours ----------

export type InsuranceMarket = 'local' | 'international';
export type InsuranceSort = 'price' | 'cover';

export interface InsuranceFilters {
  schengenOnly: boolean;
  minCover: { amount: number; currency: string } | null;
  sort: InsuranceSort;
}

export const DEFAULT_INSURANCE_FILTERS: InsuranceFilters = {
  schengenOnly: false,
  minCover: null,
  sort: 'price',
};

/** Filters that differ from the defaults (the "Süzgəc və sıralama (2)" count). */
export function activeInsuranceFilters(f: InsuranceFilters): number {
  return (f.schengenOnly ? 1 : 0) + (f.minCover ? 1 : 0) + (f.sort !== 'price' ? 1 : 0);
}

export interface InsuranceWindow {
  start?: string;
  end?: string;
  travelers?: number;
}

export function insuranceQuery(
  w: InsuranceWindow,
  f: InsuranceFilters,
  locale: string,
  passport: string,
): string {
  const q = new URLSearchParams({ locale, passport, sort: f.sort });
  if (w.start) q.set('start', w.start);
  if (w.end) q.set('end', w.end);
  if (w.travelers) q.set('travelers', String(w.travelers));
  if (f.schengenOnly) q.set('schengenOnly', '1');
  if (f.minCover) {
    q.set('minCover', String(f.minCover.amount));
    q.set('minCoverCurrency', f.minCover.currency);
  }
  return q.toString();
}

export interface InsuranceOffer {
  id: string;
  provider: string;
  market: InsuranceMarket;
  insurerName: string;
  planName: string;
  coverAmount: number | null;
  coverCurrency: string;
  medical: boolean | null;
  schengenValid: boolean | null;
  deductible: number | null;
  deductibleCurrency: string | null;
  priceCents: number;
  currency: string;
  approx: boolean;
  meetsRequirement: boolean | null;
  termsUrl: string;
  href: string;
  display: { cover: string | null; deductible: string | null; price: string };
}

export interface InsuranceResult {
  status: 'ok' | 'error';
  startDate: string;
  endDate: string;
  days: number;
  travelers: number;
  currency: string;
  isMock: boolean;
  failedMarkets: InsuranceMarket[];
  requirement: {
    line: string;
    sourceUrl: string;
    minMedicalCover: number;
    coverCurrency: string;
  } | null;
  filters: InsuranceFilters;
  total: number;
  count: number;
  coverOptions: { amount: number; currency: string; label: string }[];
  items: InsuranceOffer[];
  display: { subtitle: string; count: string };
}

export interface TourItem {
  id: string;
  provider: string;
  title: string;
  durationHours: number | null;
  rating: number | null;
  reviewCount: number | null;
  priceCents: number;
  currency: string;
  approx: boolean;
  href: string;
  display: { duration: string | null; rating: string | null; price: string };
}

export interface ToursResult {
  isMock: boolean;
  items: TourItem[];
}

export function createMoreApi(base: Api['raw']) {
  const json = (method: string, body: unknown) => ({
    method,
    body: JSON.stringify(body),
    auth: true,
  });
  const id = encodeURIComponent;
  return {
    search: (q: SearchQuery, locale: string, passport: string) =>
      base<SearchResult>(`/search?${new URLSearchParams({ ...q, locale, passport })}`, {
        auth: true,
        optionalAuth: true,
      }),
    estimate: (slug: string, e: EstimateQuery, locale: string, passport: string) =>
      base<TripEstimate>(
        `/countries/${id(slug)}/estimate?${new URLSearchParams({
          days: String(e.days),
          travelers: String(e.travelers),
          style: e.style,
          startDate: e.startDate,
          ...(e.dailyCustom ? { dailyCustom: e.dailyCustom } : {}),
          locale,
          passport,
        })}`,
        { auth: true, optionalAuth: true },
      ),
    fareCalendar: (q: FareCalendarQuery, locale: string) =>
      base<FareCalendarResult>(
        `/fare-calendar?${new URLSearchParams({
          destination: q.destination,
          ...(q.origin ? { origin: q.origin } : {}),
          ...(q.month ? { month: q.month } : {}),
          ...(q.nights ? { nights: String(q.nights) } : {}),
          locale,
        })}`,
        { auth: true },
      ),
    insurance: (
      slug: string,
      w: InsuranceWindow,
      f: InsuranceFilters,
      locale: string,
      passport: string,
    ) =>
      base<InsuranceResult>(
        `/countries/${id(slug)}/insurance?${insuranceQuery(w, f, locale, passport)}`,
        { auth: true, optionalAuth: true },
      ),
    tours: (slug: string, locale: string) =>
      base<ToursResult>(`/countries/${id(slug)}/tours?${new URLSearchParams({ locale })}`, {
        auth: true,
        optionalAuth: true,
      }),
    holidays: (locale: string) =>
      base<{ today: string; periods: HolidayPeriod[] }>(
        `/holidays?${new URLSearchParams({ locale })}`,
      ),
    holiday: (periodId: string, locale: string) =>
      base<{ period: HolidayPeriod }>(
        `/holidays/${id(periodId)}?${new URLSearchParams({ locale })}`,
      ),
    holidayTrips: (periodId: string, visa: HolidayVisaFilter, locale: string) =>
      base<HolidayTripsResult>(
        `/holidays/${id(periodId)}/trips?${new URLSearchParams({ visa, locale })}`,
        { auth: true },
      ),
    holidayReminders: () => base<HolidayReminderSettings>('/holiday-reminders', { auth: true }),
    setHolidayReminders: (s: { enabled?: boolean; kinds?: HolidayKind[] }) =>
      base<HolidayReminderSettings>('/holiday-reminders', json('PATCH', s)),
    weekendTrips: (locale: string) =>
      base<WeekendTripsResult>(`/weekend-trips?${new URLSearchParams({ locale })}`, {
        auth: true,
      }),
    trips: (locale: string) =>
      base<TripList>(`/trips?${new URLSearchParams({ locale })}`, { auth: true }),
    trip: (tripId: string, locale: string) =>
      base<TripDetail>(`/trips/${id(tripId)}?${new URLSearchParams({ locale })}`, { auth: true }),
    createTrip: (t: NewTrip) => base<TripSummary>('/trips', json('POST', t)),
    updateTrip: (tripId: string, patch: Partial<TripSwitches> & { notes?: string }) =>
      base<TripSwitches & { id: string; notes: string | null }>(
        `/trips/${id(tripId)}`,
        json('PATCH', patch),
      ),
    /** Saves the airport picks (400 `fields: ["transitAirports"]` with a localized `message`). */
    setTripAirports: (tripId: string, picks: TripAirportPicks, locale: string) =>
      base<TripDetail>(
        `/trips/${id(tripId)}?${new URLSearchParams({ locale })}`,
        json('PATCH', picks),
      ),
    airports: (locale: string) =>
      base<{ airports: PickableAirport[] }>(`/airports?${new URLSearchParams({ locale })}`),
    airport: (code: string, locale: string) =>
      base<AirportGuide>(`/airports/${id(code)}?${new URLSearchParams({ locale })}`, {
        auth: true,
        optionalAuth: true,
      }),
    /** Live Google routes for a published airport (fetched only when shown; never stored). */
    airportRoutes: (code: string, locale: string, dir: 'to_city' | 'from_city' = 'to_city') =>
      base<LiveRoutes>(`/airports/${id(code)}/routes?${new URLSearchParams({ locale, dir })}`, {
        auth: true,
        optionalAuth: true,
      }),
    deleteTrip: (tripId: string) =>
      base<null>(`/trips/${id(tripId)}`, { method: 'DELETE', auth: true }),
    /** Read-only offline copy of the trip (validated by `isValidPack` before it is stored). */
    tripPack: (tripId: string, locale: string) =>
      base<unknown>(
        `/trips/${id(tripId)}/offline-pack?${new URLSearchParams({ locale, version: '3' })}`,
        {
          auth: true,
        },
      ),
    claims: () => base<{ items: ClaimSummary[] }>('/claims', { auth: true }),
    claim: (claimId: string) => base<ClaimDetail>(`/claims/${id(claimId)}`, { auth: true }),
    buddyStatus: () => base<BuddyStatus>('/buddy/status', { auth: true }),
    plans: (filter: { destination?: string; page?: number } = {}) =>
      base<{
        items: PlanCard[];
        page: number;
        pages: number;
        total: number;
        destinations: { code: string; count: number }[];
      }>(
        `/buddy/plans?${new URLSearchParams({
          ...(filter.destination ? { destination: filter.destination } : {}),
          page: String(filter.page ?? 1),
        })}`,
        { auth: true },
      ),
    plan: (planId: string) => base<PlanDetail>(`/buddy/plans/${id(planId)}`, { auth: true }),
    createPlan: (p: NewPlan) => base<{ id: string }>('/buddy/plans', json('POST', p)),
    closePlan: (planId: string) =>
      base<{ status: string }>(`/buddy/plans/${id(planId)}/close`, json('POST', {})),
    join: (planId: string, message: string) =>
      base<{ id: string; status: JoinStatus }>(
        `/buddy/plans/${id(planId)}/requests`,
        json('POST', { message }),
      ),
    decide: (requestId: string, accept: boolean) =>
      base<{ planId: string; status: JoinStatus }>(
        `/buddy/requests/${id(requestId)}/decision`,
        json('POST', { accept }),
      ),
    cancelRequest: (requestId: string) =>
      base<null>(`/buddy/requests/${id(requestId)}`, { method: 'DELETE', auth: true }),
    mine: () => base<MinePlans>('/buddy/mine', { auth: true }),
    chats: () => base<{ items: ChatSummary[] }>('/buddy/chats', { auth: true }),
    chat: (requestId: string) =>
      base<Conversation>(`/buddy/chats/${id(requestId)}`, { auth: true }),
    sendChat: (requestId: string, body: string) =>
      base<{ ok: true }>(`/buddy/chats/${id(requestId)}`, json('POST', { body })),
    member: (memberId: string) =>
      base<MemberProfile>(`/buddy/members/${id(memberId)}`, { auth: true }),
    rate: (planId: string, rateeId: string, stars: number, comment: string) =>
      base<{ ok: true }>(
        `/buddy/plans/${id(planId)}/ratings`,
        json('POST', { rateeId, stars, comment }),
      ),
  };
}

/** Claim amounts: whole units for the claimed sum, minor units (cents) for money moved. */
export const minorToMajor = (minor: number) => Math.round(minor) / 100;

// ---------- Visa application guide + tracker ----------

export type Localized4 = string;

export interface GuideFormField {
  section: string | null;
  fieldRef: string;
  officialLabel: string;
  meaning: string;
  whatToWrite: string;
  sampleValue: string | null;
  tip: string | null;
}

export interface VisaGuideResult {
  destinationCode: string;
  slug: string;
  name: string;
  flag: string;
  kind: string;
  title: string;
  disclaimer: string;
  /** A guide is planned for this destination but not published yet. */
  preparing: boolean;
  /** Official page of a guide still being prepared (link only). */
  officialUrl: string | null;
  sharedChecklist: {
    id: string;
    intro: string | null;
    items: { id: string; label: string; description: string | null; required: boolean }[];
    checked: string[];
  } | null;
  guide: {
    intro: string | null;
    officialApplyUrl: string | null;
    steps: { title: string; text: string; officialUrl: string | null; scope: string }[];
    mistakes: { wrong: string; right: string; scope: string }[];
    /** Published guide documents (read-only); when empty the checklist is shown. */
    documents?: {
      label: string;
      description: string | null;
      required: boolean;
      sourceUrl: string | null;
      scope: string;
      /** official = required by an official source; practical = advice (older servers omit it). */
      kind?: 'official' | 'practical';
    }[];
    fees: {
      category: string;
      amountCents: number | null;
      currency: string | null;
      processing: string;
    }[];
    feesSourceUrl: string | null;
    sources: string[];
    illustrative: boolean;
  } | null;
  form: {
    code: string;
    name: string;
    intro: string | null;
    officialFormUrl: string | null;
    sourceUrl: string;
    sections: { title: string; index: number; count: number }[];
    fields: GuideFormField[];
    illustrative: boolean;
  } | null;
}

export type TrackerStepName = 'documents' | 'appointment' | 'applied' | 'decision';
export type VisaDecisionName = 'pending' | 'approved' | 'refused' | 'withdrawn';

export interface VisaApplicationItem {
  id: string;
  destinationCode: string;
  visaKind: string;
  documentsReady: boolean;
  appointmentBooked: boolean;
  /** YYYY-MM-DD only: no time, place or reference number. */
  appointmentDate: string | null;
  applied: boolean;
  decision: VisaDecisionName;
  remindAppointment: boolean;
  position: {
    next: TrackerStepName | null;
    number: number;
    total: number;
    done: Record<TrackerStepName, boolean>;
  };
}

export interface VisaApplicationPatch {
  documentsReady?: boolean;
  appointmentBooked?: boolean;
  appointmentDate?: string | null;
  applied?: boolean;
  decision?: VisaDecisionName;
  remindAppointment?: boolean;
}

export function createGuideApi(base: Api['raw']) {
  const id = encodeURIComponent;
  const json = (method: string, body: unknown) => ({
    method,
    body: JSON.stringify(body),
    auth: true,
  });
  return {
    /** Published guide only; `guide: null` while it is being prepared. */
    guide: (slug: string, locale: string, passport: string) =>
      base<VisaGuideResult>(
        `/visa/${id(slug)}/guide?${new URLSearchParams({ kind: 'tourist', locale, passport })}`,
        { auth: true, optionalAuth: true },
      ),
    applications: () =>
      base<{
        items: (VisaApplicationItem & { slug: string | null })[];
        active: number;
        maxActive: number;
      }>('/visa-applications', { auth: true }),
    startApplication: (destinationCode: string) =>
      base<VisaApplicationItem & { existing: boolean }>(
        '/visa-applications',
        json('POST', { destinationCode, visaKind: 'tourist' }),
      ),
    updateApplication: (appId: string, patch: VisaApplicationPatch) =>
      base<VisaApplicationItem>(`/visa-applications/${id(appId)}`, json('PATCH', patch)),
    deleteApplication: (appId: string) =>
      base<null>(`/visa-applications/${id(appId)}`, { method: 'DELETE', auth: true }),
  };
}

/** Field search on the form guide screen (accent- and case-insensitive). */
export function filterGuideFields<T extends GuideFormField>(fields: readonly T[], query: string) {
  const norm = (s: string) =>
    s
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLocaleLowerCase('en')
      .replace(/ı/g, 'i')
      .replace(/ə/g, 'e');
  const q = norm(query.trim());
  if (!q) return [...fields];
  return fields.filter((f) =>
    [f.fieldRef, f.officialLabel, f.meaning, f.whatToWrite, f.section ?? '']
      .map(norm)
      .some((s) => s.includes(q)),
  );
}
