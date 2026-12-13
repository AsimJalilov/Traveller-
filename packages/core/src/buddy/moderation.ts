import { z } from 'zod';

export const REPORT_REASONS = [
  'harassment',
  'scam',
  'fake_profile',
  'inappropriate',
  'safety',
  'other',
] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];

/** Distinct members reporting one plan before it is hidden until an admin looks at it. */
export const AUTO_HIDE_REPORTERS = 3;

export const reportInputSchema = z
  .object({
    reason: z.enum(REPORT_REASONS, 'reason'),
    details: z
      .string()
      .trim()
      .max(1000, 'details')
      .transform((v) => (v === '' ? null : v))
      .nullable(),
    block: z.boolean(),
  })
  // "Other" needs a few words, or the admin can't act on it.
  .refine((v) => v.reason !== 'other' || (v.details?.length ?? 0) >= 10, {
    message: 'details',
    path: ['details'],
  });
export type ReportInput = z.output<typeof reportInputSchema>;

export const ADMIN_REPORT_ACTIONS = ['dismiss', 'hide_plan', 'suspend'] as const;
export type AdminReportAction = (typeof ADMIN_REPORT_ACTIONS)[number];

export const reportResolutionSchema = z
  .object({
    action: z.enum(ADMIN_REPORT_ACTIONS, 'action'),
    note: z.string().trim().min(3, 'note').max(500, 'note'),
    hasPlan: z.boolean(),
  })
  .refine((v) => v.action !== 'hide_plan' || v.hasPlan, { message: 'noPlan', path: ['action'] });

export function shouldAutoHide(distinctOpenReporters: number): boolean {
  return distinctOpenReporters >= AUTO_HIDE_REPORTERS;
}

/** Plans a viewer may see in lists: visible, owner not suspended, and no block either way. */
export function planVisibleTo(
  plan: { ownerId: string; hiddenAt: Date | null; ownerSuspended: boolean },
  viewerId: string,
  blockedEitherWay: ReadonlySet<string>,
): boolean {
  if (plan.ownerId === viewerId) return true;
  return !plan.hiddenAt && !plan.ownerSuspended && !blockedEitherWay.has(plan.ownerId);
}
