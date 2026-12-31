import 'server-only';
import {
  ESTIMATE_MAX_DAYS,
  PACK_TRANSPORT_ROWS,
  altConditions,
  buildOfflinePack,
  tripLength,
  type OfflinePack,
  type OfflinePackVersion,
} from '@travelapp/core';
import { expenseRepo, getPrisma, tripRepo } from '@travelapp/db';
import {
  formatExpenseRate,
  formatMoney,
  getMessages,
  languageName,
  plural,
  type Locale,
} from '@travelapp/i18n';
import type { AppUser } from '@/lib/auth/session';
import { getChecklistView } from '@/lib/checklist';
import { getGuide } from '@/lib/country';
import { offlineUserKey } from '@/lib/offline-key';
import { currentRates, displayCurrency } from '@/lib/currency';
import { ledgerView } from '@/lib/expenses';
import { getTripEstimate } from '@/lib/search/estimate';
import { todayUtc } from '@/lib/search/search';
import { siteUrl } from '@/lib/seo';
import { tripPartnerHref, tripSummary } from '@/lib/trips';
import { tripSummaryJson } from '@/lib/trips-api';
import { getVisaRule } from '@/lib/visa';
import { tripAirportCards } from '@/lib/airports';
import { planForPack } from '@/lib/day-plan';

/** Currency name in the UI language from Node's ICU data; null where it has none. */
function currencyName(locale: Locale, code: string): string | null {
  try {
    const name = new Intl.DisplayNames([locale], { type: 'currency' }).of(code);
    return name && name !== code ? name : null;
  } catch {
    return null;
  }
}

/**
 * The offline pack of one of the user's trips (null for another user's or a missing trip).
 * Reuses the trip page loaders without eSIM, insurance, tours, buy advice or reminders.
 * Throws `OfflinePackError` for ended trips and packs over 64 KB.
 */
export async function loadTripPack(
  user: Pick<AppUser, 'id' | 'currency' | 'passports'>,
  tripId: string,
  locale: Locale,
  now = new Date(),
  version: OfflinePackVersion = 1,
): Promise<OfflinePack | null> {
  const db = getPrisma();
  const t = await tripRepo.getTrip(db, user.id, tripId);
  if (!t) return null;
  const today = todayUtc();
  const passport = user.passports[0]?.countryCode ?? 'AZ';
  const m = getMessages(locale);
  const summary = tripSummary(t, locale, today, null);
  const { days } = tripLength(summary.startDate, summary.endDate);
  const currency = displayCurrency(user.currency);

  const [rule, checklist, guide, rates, ledgerCtx, airports, plan] = await Promise.all([
    getVisaRule(passport, t.destinationCode).catch(() => null),
    getChecklistView(passport, t.destinationCode, locale, user.id).catch(() => null),
    getGuide(t.destinationCode, locale).catch(() => null),
    currentRates(),
    expenseRepo.getLedgerFor(db, { tripId: t.id }, user.id, now).catch(() => null),
    // v2+: published airport cards in the pack locale (v1 packs never carry them).
    version >= 2
      ? tripAirportCards(
          t,
          { locale, passportCountry: passport, userCurrency: currency },
          { maxTransport: PACK_TRANSPORT_ROWS },
        )
      : null,
    // v3: Gün-gün plan (read-only).
    version === 3
      ? planForPack(
          {
            id: t.id,
            destinationCode: t.destinationCode,
            startDate: summary.startDate,
            endDate: summary.endDate,
          },
          locale,
        )
      : null,
  ]);
  // Prices only before departure, like the trip page.
  const estimate =
    summary.startDate < today
      ? null
      : await getTripEstimate({
          countryCode: t.destinationCode,
          avgDailyUsd: guide?.avgDailyBudget ?? null,
          params: {
            days: Math.min(days, ESTIMATE_MAX_DAYS),
            travelers: t.travelers,
            style: summary.style,
            startDate: summary.startDate,
          },
          user: { homeAirport: t.originAirport, currency },
          locale,
        });
  const ledger = ledgerCtx
    ? ledgerView(ledgerCtx, locale, await expenseRepo.ledgerUsage(db, ledgerCtx), now)
    : null;

  const site = siteUrl();
  const abs = (href: string | null) => (href ? site + href : null);
  const money = (c: number | null) =>
    c !== null && t.savedCurrency ? formatMoney(locale, c, t.savedCurrency) : null;
  const visaNames = m.visaList.visaNames as Record<string, string>;
  const stay = (n: number | null) => (n ? plural(locale, m.destinations.maxStay, n) : null);

  return buildOfflinePack({
    version,
    airports: airports?.cards ?? [],
    ...(plan ? { plan } : {}),
    userKey: offlineUserKey(user.id),
    locale,
    now,
    trip: {
      id: t.id,
      destinationCode: t.destinationCode,
      name: summary.name,
      flag: summary.flag,
      originAirport: t.originAirport,
      startDate: summary.startDate,
      endDate: summary.endDate,
      travelers: t.travelers,
      flightBought: t.flightBought,
      hotelBooked: t.hotelBooked,
      savedFlightText: money(t.savedPriceCents),
      savedHotelText: money(t.savedHotelCents),
      flightUrl: abs(tripPartnerHref('flight', t.destinationCode, t.flightUrl)),
      hotelUrl: abs(tripPartnerHref('hotel', t.destinationCode, t.hotelUrl)),
      notes: t.notes,
    },
    display: tripSummaryJson(summary, locale).display,
    visa: rule
      ? {
          type: rule.type,
          maxStayDays: rule.maxStayDays,
          maxStayText: stay(rule.maxStayDays),
          notes: rule.notes,
          sourceUrl: rule.sourceUrl,
          evisaUrl: rule.evisaUrl,
          altEntry: rule.altEntry
            ? {
                visas: rule.altEntry.visas.map((v) => visaNames[v] ?? v),
                maxStayText: stay(rule.altEntry.maxStayDays),
                conditions: altConditions(rule.altEntry, locale),
              }
            : null,
        }
      : null,
    checklist: checklist
      ? {
          items: checklist.items,
          checked: checklist.checked,
          sourceUrl: checklist.sourceUrl,
          appointmentUrl: checklist.appointmentUrl,
          appointmentProvider: checklist.appointmentProvider,
        }
      : null,
    guide: guide
      ? {
          currency: guide.currency,
          currencyName: currencyName(locale, guide.currency),
          plugType: guide.plugType,
          language: languageName(locale, guide.language),
          tips: guide.tips,
        }
      : null,
    userCurrency: currency,
    rates,
    formatRate: (micros) => formatExpenseRate(locale, micros),
    budget: estimate
      ? {
          totalCents: estimate.totalCents,
          currency: estimate.currency,
          total: estimate.display.total,
        }
      : null,
    ledger: ledger
      ? {
          currency: ledger.currency,
          totalCents: ledger.totalCents,
          total: ledger.total,
          count: ledger.count,
          summary: ledger.summary,
          me: ledger.me,
          transfers: ledger.transfers,
          balances: ledger.balances,
        }
      : null,
  });
}
