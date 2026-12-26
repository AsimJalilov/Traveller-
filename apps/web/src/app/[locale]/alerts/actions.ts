'use server';
import { redirect } from 'next/navigation';
import {
  AlertLimitError,
  alertRepo,
  billingRepo,
  getPrisma,
  notificationRepo,
} from '@travelapp/db';
import { isLocale } from '@travelapp/i18n';
import { initialCheck, parseAlertForm, type AlertErrors } from '@/lib/alerts/alerts';
import { getCurrentUser } from '@/lib/auth/session';
import { userMoney } from '@/lib/currency';

export type AlertFormState =
  { status: 'idle' } | { status: 'error'; errors: AlertErrors; limit?: boolean };

function localeOf(form: FormData) {
  const l = String(form.get('locale') ?? '');
  return isLocale(l) ? l : 'az';
}

export async function createAlertAction(
  _prev: AlertFormState,
  form: FormData,
): Promise<AlertFormState> {
  const locale = localeOf(form);
  const user = await getCurrentUser();
  if (!user) redirect(`/${locale}/sign-in?next=${encodeURIComponent(`/${locale}/alerts`)}`);

  const raw = { ...Object.fromEntries(form), channels: form.getAll('channels') };
  const parsed = parseAlertForm(raw, new Date().toISOString().slice(0, 10));
  if (!parsed.ok) return { status: 'error', errors: parsed.errors };
  // Keep only channels the user has actually connected.
  const status = await notificationRepo.notificationStatus(getPrisma(), user.id);
  const reachable = { email: status.email, telegram: status.telegram, push: status.pushCount > 0 };
  const channels = parsed.data.channels.filter((c) => reachable[c]);
  if (channels.length === 0) return { status: 'error', errors: { channels: 'channels_required' } };

  let id: string;
  try {
    const plan = await billingRepo.entitlements(getPrisma(), user.id);
    id = (
      await alertRepo.createAlert(
        getPrisma(),
        user.id,
        // The target is typed in the user's currency; alerts store USD.
        {
          ...parsed.data,
          maxPrice: (await userMoney(user.currency)).toStored(parsed.data.maxPrice) / 100,
          channels,
        },
        plan.maxActiveAlerts,
      )
    ).id;
  } catch (error) {
    if (error instanceof AlertLimitError) return { status: 'error', errors: {}, limit: true };
    throw error;
  }
  await initialCheck(id, user.id);
  redirect(`/${locale}/alerts/${id}?toast=created`);
}

export async function toggleAlertAction(form: FormData) {
  const locale = localeOf(form);
  const user = await getCurrentUser();
  if (!user) redirect(`/${locale}/sign-in`);
  const id = String(form.get('id') ?? '');
  const active = form.get('active') === '1';
  try {
    const plan = await billingRepo.entitlements(getPrisma(), user.id);
    await alertRepo.setAlertActive(getPrisma(), user.id, id, active, plan.maxActiveAlerts);
  } catch (error) {
    if (!(error instanceof AlertLimitError)) throw error;
    redirect(`/${locale}/alerts/${id}?toast=limit`);
  }
  redirect(`/${locale}/alerts/${id}?toast=${active ? 'resumed' : 'paused'}`);
}

export async function deleteAlertAction(form: FormData) {
  const locale = localeOf(form);
  const user = await getCurrentUser();
  if (!user) redirect(`/${locale}/sign-in`);
  await alertRepo.deleteAlert(getPrisma(), user.id, String(form.get('id') ?? ''));
  redirect(`/${locale}/alerts?toast=deleted`);
}

/** "Tell me when it's a good time to buy" on the alert page: any plan, saved at once. */
export async function setBuyAdviceAction(id: string, on: boolean): Promise<{ ok: boolean }> {
  const user = await getCurrentUser();
  if (!user || typeof id !== 'string' || typeof on !== 'boolean') return { ok: false };
  return { ok: await alertRepo.setNotifyBuyAdvice(getPrisma(), user.id, id, on) };
}
