import 'server-only';
import { createClient } from '@supabase/supabase-js';
import { createPaymentProvider, type PaymentProviderName } from '@travelapp/core/billing';
import { billingRepo, expenseRepo, getPrisma, travelTipRepo } from '@travelapp/db';
import { getAuthMode, getSupabaseEnv } from './config';
import { markAccountDeleted } from './tombstone';

/**
 * Deletes a user everywhere (web form and mobile API share this):
 * 0) stops a renewing Premium subscription first, so a deleted account is never charged;
 * 1) deletes our data (cascades to everything the user owns; in others' expense ledgers the
 *    participant stays as "Silinmiş istifadəçi" without their descriptions);
 * 2) deletes the Supabase auth record when the service role key is configured.
 * Returns 'billing' (nothing deleted) when the subscription could not be stopped.
 */
export async function deleteUserEverywhere(user: {
  id: string;
  authId?: string | null;
}): Promise<'deleted' | 'billing'> {
  const sub = await billingRepo.renewingSubscription(getPrisma(), user.id);
  if (sub) {
    try {
      await createPaymentProvider(sub.provider as PaymentProviderName).cancelNow(sub.externalId);
      await billingRepo.markExpired(getPrisma(), user.id);
    } catch (e) {
      console.error('[deleteAccount] could not cancel subscription', (e as Error).message);
      return 'billing';
    }
  }

  await getPrisma().$transaction([
    // Shared expense ledgers of others keep the amounts as "Silinmiş istifadəçi".
    ...expenseRepo.forgetUserInLedgers(getPrisma(), user.id),
    // "Faydalı" counts on others' tips drop by the user's votes (their own tips cascade).
    travelTipRepo.forgetUserVotes(getPrisma(), user.id),
    getPrisma().user.delete({ where: { id: user.id } }),
    ...(user.authId ? [markAccountDeleted(user.authId)] : []),
  ]);

  if (getAuthMode() !== 'dev') {
    const env = getSupabaseEnv()!;
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (serviceKey && user.authId) {
      const admin = createClient(env.url, serviceKey, { auth: { persistSession: false } });
      const { error } = await admin.auth.admin.deleteUser(user.authId);
      if (error) console.error('[deleteAccount] Supabase auth user deletion failed', error.message);
    } else {
      console.warn(
        '[deleteAccount] SUPABASE_SERVICE_ROLE_KEY missing — app data deleted, auth record kept',
      );
    }
  }
  return 'deleted';
}
