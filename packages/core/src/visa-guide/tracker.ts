import { z } from 'zod';
import { addDays } from '../travel/money';
import { TRIP_REMINDER_HOUR, localDay, localHour } from '../trips/reminders';
import { VISA_KINDS } from './content';

/**
 * "Mənim müraciətim": a personal tracker of one visa application. Only step status and dates
 * are stored (appointment: the date only). No reference numbers, passport numbers, form answers
 * or documents. At most 10 active (undecided) applications per user, for every plan.
 */

export const MAX_ACTIVE_VISA_APPLICATIONS = 10;

export const TRACKER_STEPS = ['documents', 'appointment', 'applied', 'decision'] as const;
export type TrackerStep = (typeof TRACKER_STEPS)[number];

export const VISA_DECISIONS = ['pending', 'approved', 'refused', 'withdrawn'] as const;
export type VisaDecision = (typeof VISA_DECISIONS)[number];

export interface ApplicationState {
  documentsReadyAt: Date | null;
  appointmentBookedAt: Date | null;
  appointmentDate: Date | string | null;
  appliedAt: Date | null;
  decision: VisaDecision;
}

export interface TrackerPosition {
  /** Next step to do; null once a decision is recorded. */
  next: TrackerStep | null;
  /** 1–4: the step the user is on ("Addım 2/4"); 4 when decided. */
  number: number;
  total: number;
  done: Record<TrackerStep, boolean>;
}

export function trackerStep(app: ApplicationState): TrackerPosition {
  const done: Record<TrackerStep, boolean> = {
    documents: !!app.documentsReadyAt,
    appointment: !!app.appointmentBookedAt,
    applied: !!app.appliedAt,
    decision: app.decision !== 'pending',
  };
  // A decision (also a refusal or a withdrawal before applying) ends the application.
  const next = done.decision ? null : (TRACKER_STEPS.find((s) => !done[s]) ?? null);
  return {
    next,
    number: next ? TRACKER_STEPS.indexOf(next) + 1 : TRACKER_STEPS.length,
    total: TRACKER_STEPS.length,
    done,
  };
}

export const isActiveApplication = (a: { decision: string }) => a.decision === 'pending';

const isoDay = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'date')
  .refine((v) => !Number.isNaN(new Date(`${v}T00:00:00Z`).getTime()), 'date');

export const applicationCreateSchema = z.object({
  destinationCode: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{2}$/, 'destination'),
  visaKind: z.enum(VISA_KINDS).default('tourist'),
  tripId: z.string().trim().max(40).nullable().optional(),
});
export type ApplicationCreateInput = z.output<typeof applicationCreateSchema>;

/** Step switches as the user ticks them; dates are set by the server when a step is ticked. */
export const applicationUpdateSchema = z
  .object({
    documentsReady: z.boolean(),
    appointmentBooked: z.boolean(),
    /** Date only (YYYY-MM-DD) or null; within a year back and two years ahead. */
    appointmentDate: isoDay.nullable(),
    applied: z.boolean(),
    decision: z.enum(VISA_DECISIONS),
    remindAppointment: z.boolean(),
  })
  .partial()
  .strict();
export type ApplicationUpdateInput = z.output<typeof applicationUpdateSchema>;

export function appointmentDateInRange(day: string, today: string): boolean {
  return day >= addDays(today, -366) && day <= addDays(today, 731);
}

/** Server-side: switches → stored step dates (ticking keeps the first date; unticking clears). */
export function applyApplicationUpdate(
  current: ApplicationState & { decisionAt: Date | null; remindAppointment: boolean },
  input: ApplicationUpdateInput,
  now: Date,
) {
  const at = (on: boolean | undefined, prev: Date | null) =>
    on === undefined ? prev : on ? (prev ?? now) : null;
  const decision = input.decision ?? current.decision;
  return {
    documentsReadyAt: at(input.documentsReady, current.documentsReadyAt),
    appointmentBookedAt: at(input.appointmentBooked, current.appointmentBookedAt),
    appointmentDate:
      input.appointmentDate === undefined
        ? current.appointmentDate === null
          ? null
          : new Date(current.appointmentDate)
        : input.appointmentDate === null
          ? null
          : new Date(`${input.appointmentDate}T00:00:00Z`),
    appliedAt: at(input.applied, current.appliedAt),
    decision,
    decisionAt:
      decision === 'pending'
        ? null
        : decision === current.decision
          ? (current.decisionAt ?? now)
          : now,
    remindAppointment: input.remindAppointment ?? current.remindAppointment,
  };
}

export type ApplicationReminderKind = 'appointment_tomorrow';

/**
 * Notices due for one application at `now`: "appointment tomorrow" on the day before the
 * appointment, from 09:00 Asia/Baku, once (the caller logs the (kind, step) it sent).
 */
export function dueApplicationReminders(
  app: ApplicationState & { remindAppointment: boolean },
  now: Date,
  sent: ReadonlySet<string> = new Set(),
): { kind: ApplicationReminderKind; step: string }[] {
  if (!app.remindAppointment || app.decision !== 'pending' || app.appliedAt) return [];
  if (!app.appointmentDate) return [];
  const day =
    typeof app.appointmentDate === 'string'
      ? app.appointmentDate.slice(0, 10)
      : app.appointmentDate.toISOString().slice(0, 10);
  if (localHour(now) < TRIP_REMINDER_HOUR) return [];
  if (addDays(localDay(now), 1) !== day) return [];
  const key = `appointment_tomorrow:${day}`;
  return sent.has(key) ? [] : [{ kind: 'appointment_tomorrow', step: day }];
}

/** Weekly "check appointments" reminder created from the tracker (existing Reminder model). */
export const WEEKLY_APPOINTMENT_REMINDER = {
  daysOfWeek: [1],
  timeOfDay: '09:00',
  timezone: 'Asia/Baku',
} as const;
