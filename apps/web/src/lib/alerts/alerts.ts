import 'server-only';
import {
  DEFAULT_ALERT_CHECK_HOURS,
  DESTINATION_AIRPORTS,
  alertInputSchema,
  checkAlertDates,
  checkAlert,
  createFlightProvider,
  parseHours,
  parseTtl,
  type AlertInput,
} from '@travelapp/core';
import { alertRepo, PrismaAlertStore, getPrisma } from '@travelapp/db';
import type { Locale } from '@travelapp/i18n';
import { getSearchCache } from '@/lib/search/redis';
import { getDestinations } from '@/lib/visa';

export const ALERT_FIELDS = [
  'origin',
  'destination',
  'departFrom',
  'departTo',
  'nights',
  'maxPrice',
  'dropPercent',
  'channels',
] as const;
export type AlertField = (typeof ALERT_FIELDS)[number];
export type AlertErrors = Partial<Record<AlertField, string>>;

const ERROR_CODES = new Set([
  'origin_invalid',
  'destination_invalid',
  'same_route',
  'date_invalid',
  'window_invalid',
  'window_too_long',
  'date_in_past',
  'date_too_far',
  'nights_invalid',
  'price_invalid',
  'channels_required',
]);

export function checkIntervalHours() {
  return parseHours(process.env.ALERT_CHECK_INTERVAL_HOURS, DEFAULT_ALERT_CHECK_HOURS);
}

/** Destinations the user can pick: countries with a known airport, nicest name first. */
export async function destinationOptions(passport: string, locale: Locale) {
  const all = (await getDestinations(passport, locale)) ?? [];
  return all
    .filter((d) => d.code !== passport && DESTINATION_AIRPORTS[d.code])
    .map((d) => ({
      code: d.code,
      airport: DESTINATION_AIRPORTS[d.code] as string,
      name: d.name,
      flag: d.flag,
      visa: d.type,
    }))
    .sort((a, b) => a.name.localeCompare(b.name, locale));
}

/** Destination field holds a country code; the alert stores its airport. */
export function parseAlertForm(
  form: Record<string, FormDataEntryValue | FormDataEntryValue[] | undefined>,
  today: string,
): { ok: true; data: AlertInput } | { ok: false; errors: AlertErrors } {
  const country = String(form.destination ?? '').toUpperCase();
  const airport = DESTINATION_AIRPORTS[country];
  const r = alertInputSchema.safeParse({
    ...form,
    destination: airport ?? '',
    countryCode: airport ? country : '',
  });
  if (!r.success) {
    const errors: AlertErrors = {};
    for (const issue of r.error.issues) {
      const field = String(issue.path[0] ?? '') as AlertField;
      errors[field] ??= ERROR_CODES.has(issue.message) ? issue.message : 'generic';
    }
    return { ok: false, errors };
  }
  const dateError = checkAlertDates(r.data, today);
  if (dateError) return { ok: false, errors: { departTo: dateError } };
  return { ok: true, data: r.data };
}

/** First price right after creation, so the chart is not empty. Never notifies. */
export async function initialCheck(alertId: string, userId: string) {
  const db = getPrisma();
  const alert = await db.priceAlert.findFirst({
    where: { id: alertId, userId },
    include: { user: true },
  });
  if (!alert) return;
  try {
    await checkAlert(alertRepo.toAlertRecord(alert, alert.user), {
      flights: createFlightProvider(),
      store: new PrismaAlertStore(db),
      notifiers: [],
      buildMessage: () => {
        throw new Error('not used');
      },
      cache: getSearchCache(),
      cacheTtlSeconds: parseTtl(process.env.SEARCH_CACHE_TTL_SECONDS),
      notify: false,
    });
  } catch (error) {
    // The worker will retry on its next run.
    console.error('[alerts] initial check failed:', error instanceof Error ? error.message : error);
  }
}
