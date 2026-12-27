'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { DISCOUNT_REPORT_REASONS, type DiscountReportReason } from '@travelapp/core';
import { DiscountCodeError, discountCodeRepo, getPrisma } from '@travelapp/db';
import { isLocale } from '@travelapp/i18n';
import { getCurrentUser, isStaff } from '@/lib/auth/session';

/** Every action re-checks permissions — never trust that the page was protected. */
async function staffOrThrow() {
  const user = await getCurrentUser();
  if (!user || !isStaff(user)) throw new Error('Forbidden');
  return user;
}

const localeOf = (form: FormData) => {
  const l = String(form.get('locale') ?? '');
  return isLocale(l) ? l : 'az';
};

const reasonOf = (form: FormData): DiscountReportReason => {
  const r = String(form.get('reason') ?? '');
  return (DISCOUNT_REPORT_REASONS as readonly string[]).includes(r)
    ? (r as DiscountReportReason)
    : 'other';
};

/** Back to the same queue (and filters) with a toast. */
function back(form: FormData, toast: string): never {
  const locale = localeOf(form);
  const ret = String(form.get('return') ?? '');
  const base = `/${locale}/admin/discount-codes`;
  const safe = ret.startsWith(`${base}?`) || ret === base ? ret : base;
  const u = new URL(safe, 'https://x.invalid');
  u.searchParams.set('toast', toast);
  revalidatePath('/[locale]/admin', 'layout');
  revalidatePath('/[locale]/discount-codes', 'layout');
  redirect(`${u.pathname}${u.search}`);
}

async function run(form: FormData, toast: string, fn: (id: string) => Promise<unknown>) {
  await staffOrThrow();
  const id = String(form.get('id') ?? '');
  try {
    await fn(id);
  } catch (e) {
    if (e instanceof DiscountCodeError) back(form, 'error');
    throw e;
  }
  back(form, toast);
}

export async function approveAction(form: FormData) {
  await run(form, 'approved', (id) => discountCodeRepo.adminApprove(getPrisma(), id));
}
export async function editBrandAction(form: FormData) {
  await run(form, 'brandUpdated', (id) =>
    discountCodeRepo.adminEditBrand(getPrisma(), id, String(form.get('brand') ?? '')),
  );
}
export async function rejectAction(form: FormData) {
  await run(form, 'rejected', (id) =>
    discountCodeRepo.adminReject(getPrisma(), id, reasonOf(form)),
  );
}
export async function hideAction(form: FormData) {
  await run(form, 'hidden', (id) => discountCodeRepo.adminHide(getPrisma(), id, reasonOf(form)));
}
export async function unhideAction(form: FormData) {
  await run(form, 'unhidden', (id) => discountCodeRepo.adminUnhide(getPrisma(), id));
}
export async function deleteAction(form: FormData) {
  await run(form, 'deleted', (id) => discountCodeRepo.adminDelete(getPrisma(), id));
}
export async function suspendAction(form: FormData) {
  const reason = String(form.get('reason') ?? '').trim();
  if (!reason) back(form, 'error');
  await run(form, 'suspended', (userId) =>
    discountCodeRepo.suspendMember(getPrisma(), userId, reason),
  );
}
export async function unsuspendAction(form: FormData) {
  await run(form, 'unsuspended', (userId) => discountCodeRepo.liftSuspension(getPrisma(), userId));
}
export async function resolveReportAction(form: FormData) {
  const action = form.get('action') === 'actioned' ? 'actioned' : 'dismiss';
  await run(form, 'resolved', (reportId) =>
    discountCodeRepo.adminResolveReport(
      getPrisma(),
      reportId,
      action,
      String(form.get('note') ?? ''),
    ),
  );
}

/**
 * Admin views the code text. Each view writes an audit line (who, which code, when; never the
 * code itself) to the server log — there is no audit table yet.
 */
export async function adminRevealAction(id: string): Promise<string | null> {
  const user = await staffOrThrow();
  const code = await discountCodeRepo.adminRevealCode(getPrisma(), id);
  console.info(
    `[audit] discount-code reveal admin=${user.id} code=${id} at=${new Date().toISOString()}`,
  );
  return code;
}
