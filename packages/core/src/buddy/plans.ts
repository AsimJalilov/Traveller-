import { z } from 'zod';

export const MAX_OPEN_PLANS = 5;
export const MAX_PENDING_REQUESTS = 20;
export const MAX_SPOTS = 10;
export const MAX_TRIP_DAYS = 60;

const DAY = 86_400_000;
const dateField = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'date')
  .transform((v) => new Date(`${v}T00:00:00Z`))
  .refine((d) => !Number.isNaN(d.getTime()), 'date');

const optionalInt = (min: number, max: number, code: string) =>
  z
    .string()
    .trim()
    .transform((v) => (v === '' ? null : Number(v)))
    .refine((v) => v === null || (Number.isInteger(v) && v >= min && v <= max), code);

/** "Today" for validation is passed in, so tests and time zones stay predictable. */
export function tripPlanInputSchema(today: Date) {
  const start = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
  return z
    .object({
      destinationCode: z
        .string()
        .trim()
        .toUpperCase()
        .regex(/^[A-Z]{2}$/, 'destination'),
      city: z
        .string()
        .trim()
        .max(80, 'city')
        .transform((v) => (v === '' ? null : v))
        .nullable(),
      startDate: dateField,
      endDate: dateField,
      spots: z.coerce.number().int('spots').min(1, 'spots').max(MAX_SPOTS, 'spots'),
      budgetUsd: optionalInt(10, 100_000, 'budget'),
      description: z.string().trim().min(20, 'description').max(1000, 'description'),
    })
    .superRefine((v, ctx) => {
      if (v.startDate.getTime() < start)
        ctx.addIssue({ code: 'custom', message: 'pastDate', path: ['startDate'] });
      else if (v.startDate.getTime() > start + 366 * DAY)
        ctx.addIssue({ code: 'custom', message: 'tooFar', path: ['startDate'] });
      if (v.endDate < v.startDate)
        ctx.addIssue({ code: 'custom', message: 'endBeforeStart', path: ['endDate'] });
      else if (v.endDate.getTime() - v.startDate.getTime() > MAX_TRIP_DAYS * DAY)
        ctx.addIssue({ code: 'custom', message: 'tooLong', path: ['endDate'] });
    });
}

export type TripPlanInput = z.output<ReturnType<typeof tripPlanInputSchema>>;

export const joinRequestInputSchema = z.object({
  message: z.string().trim().min(10, 'message').max(500, 'message'),
});

export type PlanStatus = 'open' | 'full' | 'closed' | 'cancelled';
export type JoinStatus = 'pending' | 'accepted' | 'declined' | 'cancelled';

/** Who may ask to join: not the owner, plan still open and in the future, no earlier request. */
export function canRequestJoin(
  plan: { ownerId: string; status: PlanStatus; endDate: Date },
  viewerId: string,
  existing: JoinStatus | null,
  today: Date,
): 'ok' | 'own' | 'closed' | 'past' | 'already' {
  if (plan.ownerId === viewerId) return 'own';
  if (plan.status !== 'open') return 'closed';
  if (
    plan.endDate.getTime() <
    Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate())
  )
    return 'past';
  // A declined or cancelled request can't be re-sent: the owner already decided (or you withdrew).
  if (existing) return 'already';
  return 'ok';
}

/** Contact details are shared only between the owner and an accepted member, both ways. */
export function canSeeContacts(
  viewerId: string,
  plan: { ownerId: string },
  request: { requesterId: string; status: JoinStatus } | null,
): boolean {
  if (!request || request.status !== 'accepted') return false;
  return viewerId === plan.ownerId || viewerId === request.requesterId;
}
