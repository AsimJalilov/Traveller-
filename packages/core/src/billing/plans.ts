/** Premium plans, what each tier allows, and whether a stored subscription is active. */

export type BillingPeriod = 'monthly' | 'yearly';
export const BILLING_PERIODS: readonly BillingPeriod[] = ['monthly', 'yearly'];
export type SubscriptionStatus = 'active' | 'past_due' | 'canceled' | 'expired';

export interface Entitlements {
  premium: boolean;
  maxActiveAlerts: number;
  alertCheckHours: number;
  maxReminders: number;
  assistantPerDay: number;
  /** "Ən ucuz vaxt" follow-up questions per rolling 24 h (the paragraph is free). */
  advisorPerDay: number;
  /** Səfərlərim: trips with endDate >= today at the same time (past trips never count). */
  maxUpcomingTrips: number;
  /** Trip expense split: people in one ledger (the owner counts), read from the owner's plan. */
  maxExpenseParticipants: number;
  /** Trip expense split: expenses in one ledger. */
  maxExpensesPerLedger: number;
}

/** Free tier: enough to try every feature. Premium: more of each, and faster price checks. */
export const FREE: Entitlements = {
  premium: false,
  maxActiveAlerts: 5,
  alertCheckHours: 6,
  maxReminders: 3,
  assistantPerDay: 10,
  advisorPerDay: 5,
  maxUpcomingTrips: 3,
  maxExpenseParticipants: 6,
  maxExpensesPerLedger: 60,
};
export const PREMIUM: Entitlements = {
  premium: true,
  maxActiveAlerts: 30,
  alertCheckHours: 1,
  maxReminders: 20,
  assistantPerDay: 100,
  advisorPerDay: 50,
  maxUpcomingTrips: 30,
  maxExpenseParticipants: 12,
  maxExpensesPerLedger: 300,
};

/** A card payment that failed keeps Premium for a few days while the provider retries. */
export const PAST_DUE_GRACE_DAYS = 3;

export interface SubscriptionFacts {
  status: SubscriptionStatus;
  currentPeriodEnd: Date;
}

/**
 * Premium lasts until the paid period ends: a cancelled subscription keeps it until then,
 * a past-due one for a short grace period, an expired one not at all.
 */
export function isPremiumActive(sub: SubscriptionFacts | null | undefined, now = new Date()) {
  if (!sub) return false;
  const end = sub.currentPeriodEnd.getTime();
  switch (sub.status) {
    case 'active':
    case 'canceled':
      return end > now.getTime();
    case 'past_due':
      return end + PAST_DUE_GRACE_DAYS * 86_400_000 > now.getTime();
    default:
      return false;
  }
}

export function entitlementsFor(sub: SubscriptionFacts | null | undefined, now = new Date()) {
  return isPremiumActive(sub, now) ? PREMIUM : FREE;
}

/** Prices shown to users, in minor units. They must match what the provider charges. */
export interface PlanPrice {
  currency: string;
  monthly: number;
  yearly: number;
}

const int = (v: string | undefined, d: number) => {
  const n = Number(v);
  return Number.isInteger(n) && n > 0 ? n : d;
};

export function priceFor(
  provider: string,
  env: Record<string, string | undefined> = process.env,
): PlanPrice {
  if (provider === 'azn')
    return {
      currency: 'AZN',
      monthly: int(env.PREMIUM_AZN_MONTHLY, 849),
      yearly: int(env.PREMIUM_AZN_YEARLY, 6999),
    };
  return {
    currency: 'USD',
    monthly: int(env.PREMIUM_USD_MONTHLY, 499),
    yearly: int(env.PREMIUM_USD_YEARLY, 3999),
  };
}

/** How much a yearly plan saves against twelve monthly payments, in whole percent. */
export function yearlySavingPercent(p: PlanPrice) {
  const full = p.monthly * 12;
  return full > 0 ? Math.max(0, Math.round(((full - p.yearly) / full) * 100)) : 0;
}

export function addPeriod(from: Date, period: BillingPeriod) {
  const d = new Date(from);
  if (period === 'monthly') d.setUTCMonth(d.getUTCMonth() + 1);
  else d.setUTCFullYear(d.getUTCFullYear() + 1);
  return d;
}
