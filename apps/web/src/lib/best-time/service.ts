import 'server-only';
import {
  ADVISOR_DEFAULT_DAILY_CAP,
  REQUEST_LIMITS,
  buildOutlook,
  parseBestTimeQuery,
  type AdvisorTurn,
  type AskResult,
  type BestTimeOutlook,
  type BestTimeQuery,
  type ExplainResult,
} from '@travelapp/core';
import {
  askOutlook,
  createAdvisorModel,
  explainOutlook,
  type AdvisorModelProvider,
  type AdvisorServiceDeps,
} from '@travelapp/core/advisor';
import { advisorRepo, billingRepo, getPrisma } from '@travelapp/db';
import { getMessages, regionName, type Locale } from '@travelapp/i18n';
import type { AppUser } from '@/lib/auth/session';
import { userMoney } from '@/lib/currency';
import { counterStore, withinLimit } from '@/lib/rate-limit';
import { getSearchCache } from '@/lib/search/redis';
import { todayUtc } from '@/lib/search/search';
import { getBestTimeInput, type BestTimeDeps } from './loader';
import { advisorContext, outlookView, type OutlookView } from './view';

export type RawBestTime = {
  to?: string | null;
  from?: string | null;
  nights?: string | null;
  travellers?: string | null;
  style?: string | null;
};

export type BestTimeLoad =
  | { kind: 'ok'; query: BestTimeQuery; outlook: BestTimeOutlook; view: OutlookView }
  | { kind: 'invalid'; field: string; code: string }
  | { kind: 'no_airport'; countryCode: string }
  | { kind: 'provider_failed'; query: BestTimeQuery };

/** Raw query from page or API params; the origin falls back to the user's home airport. */
export function rawBestTime(
  get: (k: string) => string | null | undefined,
  homeAirport: string | null,
): RawBestTime {
  return {
    to: get('to') ?? null,
    from: get('from') || homeAirport || null,
    nights: get('nights') ?? null,
    travellers: get('travellers') ?? null,
    style: get('style') ?? null,
  };
}

export const passportOfUser = (user: Pick<AppUser, 'passports'>) =>
  user.passports[0]?.countryCode ?? 'AZ';

/** Outlook + view for a signed-in user (provider calls cached; see `getBestTimeInput`). */
export async function loadBestTime(
  user: Pick<AppUser, 'homeAirport' | 'currency' | 'passports'>,
  raw: RawBestTime,
  locale: Locale,
  deps?: BestTimeDeps,
): Promise<BestTimeLoad> {
  const parsed = parseBestTimeQuery(raw);
  if (!parsed.ok) {
    if (parsed.code === 'no_airport' && parsed.countryCode)
      return { kind: 'no_airport', countryCode: parsed.countryCode };
    return { kind: 'invalid', field: parsed.field, code: parsed.code };
  }
  const query = parsed.query;
  const today = deps?.today ?? todayUtc();
  const input = await getBestTimeInput(
    { homeAirport: user.homeAirport, currency: user.currency, passport: passportOfUser(user) },
    query,
    locale,
    deps,
  );
  const outlook = buildOutlook(input, today);
  if (outlook.allFailed) return { kind: 'provider_failed', query };
  const m = await userMoney(user.currency);
  const view = outlookView(outlook, {
    locale,
    t: getMessages(locale),
    destinationName: regionName(locale, query.countryCode),
    today,
    toProviderUnits: (cents) =>
      Math.ceil((outlook.currency === m.currency ? m.toStored(cents / 100) : cents) / 100),
  });
  return { kind: 'ok', query, outlook, view };
}

let model: AdvisorModelProvider | null = null;
const getModel = () => (model ??= createAdvisorModel());

/** ADVISOR_DAILY_CAP: Claude calls per day for the whole app (default 2000). */
export function advisorDailyCap(raw = process.env.ADVISOR_DAILY_CAP): number {
  const n = Number(raw);
  return raw !== undefined && raw !== '' && Number.isFinite(n) && n >= 0
    ? Math.floor(n)
    : ADVISOR_DEFAULT_DAILY_CAP;
}

function serviceDeps(userId: string, destination: string): AdvisorServiceDeps {
  const m = getModel();
  const db = getPrisma();
  return {
    model: m,
    cache: getSearchCache(),
    explainTtlSeconds: 3600,
    counter: counterStore(),
    dailyCap: advisorDailyCap(),
    today: todayUtc(),
    log: (kind, outcome) =>
      advisorRepo.logUsage(db, { userId, destination, provider: m.name, kind, outcome }),
    onError: (e) => console.error('[advisor]', e instanceof Error ? e.message : e),
  };
}

export async function explainForUser(
  userId: string,
  load: Extract<BestTimeLoad, { kind: 'ok' }>,
  locale: Locale,
): Promise<ExplainResult> {
  const ctx = advisorContext(load.outlook, load.view, locale, getMessages(locale));
  return explainOutlook(ctx, load.outlook.dataVersion, serviceDeps(userId, load.query.destination));
}

export async function askForUser(
  userId: string,
  load: Extract<BestTimeLoad, { kind: 'ok' }>,
  locale: Locale,
  question: string,
  history: AdvisorTurn[],
): Promise<AskResult & { limit: number; premium: boolean }> {
  const db = getPrisma();
  const plan = await billingRepo.entitlements(db, userId);
  const ctx = advisorContext(load.outlook, load.view, locale, getMessages(locale));
  const r = await askOutlook(ctx, question, history, {
    ...serviceDeps(userId, load.query.destination),
    burst: () => withinLimit(REQUEST_LIMITS.advisorBurst, userId),
    usage: () => advisorRepo.questionUsage(db, userId),
    limit: plan.advisorPerDay,
  });
  return { ...r, limit: plan.advisorPerDay, premium: plan.premium };
}

/** Questions left today for the counter under the composer. */
export async function advisorAllowance(userId: string) {
  const db = getPrisma();
  const [plan, usage] = await Promise.all([
    billingRepo.entitlements(db, userId),
    advisorRepo.questionUsage(db, userId),
  ]);
  return {
    limit: plan.advisorPerDay,
    left: Math.max(0, plan.advisorPerDay - usage.count),
    premium: plan.premium,
    resetAt: usage.resetAt,
  };
}

/** Name of the configured AI provider (mock | claude). */
export const advisorProviderName = () => getModel().name;
