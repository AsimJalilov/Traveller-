import { z } from 'zod';
import { IATA_CODE } from '../travel/airports';
import { addDays, nightsBetween } from '../travel/money';
import { DROP_PERCENT_OPTIONS } from './evaluate';

export const MAX_ACTIVE_ALERTS = 20;
export const MAX_ALERT_WINDOW_DAYS = 60;
export const ALERT_CHANNELS = ['telegram', 'push', 'email'] as const;

const channelList = z.preprocess(
  (v) => (v === undefined || v === null ? [] : Array.isArray(v) ? v : [v]),
  z.array(z.enum(ALERT_CHANNELS)).min(1, 'channels_required'),
);

export const alertInputSchema = z
  .object({
    origin: z.string().trim().toUpperCase().regex(IATA_CODE, 'origin_invalid'),
    destination: z.string().trim().toUpperCase().regex(IATA_CODE, 'destination_invalid'),
    countryCode: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z]{2}$/)
      .optional()
      .or(z.literal('').transform(() => undefined)),
    departFrom: z.iso.date('date_invalid'),
    departTo: z.iso.date('date_invalid'),
    nights: z.coerce
      .number('nights_invalid')
      .int('nights_invalid')
      .min(1, 'nights_invalid')
      .max(30, 'nights_invalid'),
    maxPrice: z.coerce
      .number('price_invalid')
      .min(10, 'price_invalid')
      .max(20_000, 'price_invalid'),
    dropPercent: z.preprocess(
      (v) => (v === '' || v === '0' || v === undefined || v === null ? null : Number(v)),
      z
        .number()
        .refine((n) => (DROP_PERCENT_OPTIONS as readonly number[]).includes(n), 'generic')
        .nullable(),
    ),
    notifyRise: z.preprocess(
      (v) => v === true || v === 'on' || v === '1' || v === 'true',
      z.boolean(),
    ),
    channels: channelList,
  })
  .superRefine((v, ctx) => {
    if (v.origin === v.destination)
      ctx.addIssue({ code: 'custom', path: ['destination'], message: 'same_route' });
    const span = nightsBetween(v.departFrom, v.departTo);
    if (span < 0) ctx.addIssue({ code: 'custom', path: ['departTo'], message: 'window_invalid' });
    else if (span > MAX_ALERT_WINDOW_DAYS)
      ctx.addIssue({ code: 'custom', path: ['departTo'], message: 'window_too_long' });
  });

export type AlertInput = z.output<typeof alertInputSchema>;

/** Date checks that depend on "today" (kept out of the schema so it stays pure). */
export function checkAlertDates(input: Pick<AlertInput, 'departTo'>, today: string): string | null {
  if (input.departTo < today) return 'date_in_past';
  if (input.departTo > addDays(today, 365)) return 'date_too_far';
  return null;
}
