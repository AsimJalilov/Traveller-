import { z } from 'zod';
import { containsLink } from '../text/links';

export const MAX_SLOT_WATCHES = 10;
/** Per-user limits that keep crowd reports useful and spam-free. */
export const SLOT_REPORT_LIMITS = { perDay: 5, sameDestinationMinutes: 30 } as const;
/** A watcher gets at most one slot notification per destination in this window. */
export const SLOT_NOTIFY_THROTTLE_MINUTES = 30;
/** Reports older than this are hidden (slots go fast). */
export const SLOT_REPORT_TTL_HOURS = 72;

const HHMM = /^([01]\d|2[0-3]):([0-5]\d)$/;
/** Free text must not carry links (shared detector) or markup: notifications only ever link to the admin-verified official URL. */
const LINKISH = (v: string) => containsLink(v) || /[<>]/.test(v);

const isoDay = (d: Date) => d.toISOString().slice(0, 10);

export function slotReportSchema(now: Date = new Date()) {
  const min = isoDay(new Date(now.getTime() - 86_400_000)); // timezone tolerance
  const max = isoDay(new Date(now.getTime() + 366 * 86_400_000));
  return z.object({
    passportCountryCode: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z]{2}$/, 'country'),
    destinationCode: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z]{2}$/, 'destination'),
    slotDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'date')
      .refine((v) => !Number.isNaN(new Date(`${v}T00:00:00Z`).getTime()), 'date')
      .refine((v) => v >= min, 'pastDate')
      .refine((v) => v <= max, 'farDate'),
    slotTime: z
      .string()
      .trim()
      .transform((v) => (v === '' ? null : v))
      .nullable()
      .refine((v) => v === null || HHMM.test(v), 'time'),
    centre: z
      .string()
      .trim()
      .max(60, 'tooLong')
      .transform((v) => (v === '' ? null : v.replace(/\s+/g, ' ')))
      .nullable()
      .refine((v) => v === null || !LINKISH(v), 'noLinks'),
  });
}

export type SlotReportInput = z.output<ReturnType<typeof slotReportSchema>>;

export type ReportLimitError = 'dailyLimit' | 'tooSoon';

/** Checks the reporter's recent reports against SLOT_REPORT_LIMITS. */
export function checkReportLimits(
  recent: { destinationCode: string; createdAt: Date }[],
  destinationCode: string,
  now: Date = new Date(),
): ReportLimitError | null {
  const dayAgo = now.getTime() - 86_400_000;
  if (recent.filter((r) => r.createdAt.getTime() > dayAgo).length >= SLOT_REPORT_LIMITS.perDay)
    return 'dailyLimit';
  const soon = now.getTime() - SLOT_REPORT_LIMITS.sameDestinationMinutes * 60_000;
  if (recent.some((r) => r.destinationCode === destinationCode && r.createdAt.getTime() > soon))
    return 'tooSoon';
  return null;
}

/**
 * A report is shown while it's fresh, the slot date hasn't passed, and the community hasn't
 * marked it gone (at least 2 "gone" votes and more gone than confirm).
 */
export function isReportVisible(
  r: { slotDate: Date; createdAt: Date; confirmCount: number; goneCount: number },
  now: Date = new Date(),
): boolean {
  if (now.getTime() - r.createdAt.getTime() > SLOT_REPORT_TTL_HOURS * 3_600_000) return false;
  if (isoDay(r.slotDate) < isoDay(new Date(now.getTime() - 86_400_000))) return false;
  return !(r.goneCount >= 2 && r.goneCount > r.confirmCount);
}

export function shouldNotifyWatcher(lastNotifiedAt: Date | null, now: Date = new Date()): boolean {
  return (
    !lastNotifiedAt ||
    now.getTime() - lastNotifiedAt.getTime() >= SLOT_NOTIFY_THROTTLE_MINUTES * 60_000
  );
}

// ---------- Official availability source (adapter) ----------

export interface AvailableSlot {
  slotDate: string; // YYYY-MM-DD
  slotTime: string | null; // HH:MM
  centre: string | null;
}

/**
 * Official appointment availability. Implement ONLY on top of an official API or a feed the
 * provider has given written permission to use — never by scraping or automating their website.
 */
export interface AppointmentAvailabilityProvider {
  readonly name: string;
  getAvailableSlots(passportCountryCode: string, destinationCode: string): Promise<AvailableSlot[]>;
}

/** Test/dev double: returns whatever slots it was given. */
export class MockAppointmentAvailabilityProvider implements AppointmentAvailabilityProvider {
  readonly name = 'mock';
  constructor(private readonly slots: Record<string, AvailableSlot[]> = {}) {}
  async getAvailableSlots(passport: string, destination: string) {
    return this.slots[`${passport}-${destination}`] ?? [];
  }
}

/** None configured by default: there is no official source yet. */
export function createAvailabilityProvider(
  env: Record<string, string | undefined> = process.env,
): AppointmentAvailabilityProvider | null {
  const name = env.APPOINTMENT_PROVIDER ?? 'none';
  if (name === 'none' || name === '') return null;
  if (name === 'mock') return new MockAppointmentAvailabilityProvider();
  throw new Error(
    `Unknown APPOINTMENT_PROVIDER "${name}" (expected none | mock; real sources need an official API)`,
  );
}
