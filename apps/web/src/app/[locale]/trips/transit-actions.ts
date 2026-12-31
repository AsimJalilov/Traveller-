'use server';
import { revalidatePath } from 'next/cache';
import { parseHeldVisasInput } from '@travelapp/core';
import { getPrisma, tripRepo } from '@travelapp/db';
import { isLocale } from '@travelapp/i18n';
import { getCurrentUser } from '@/lib/auth/session';
import { withinLimit } from '@/lib/rate-limit';
import { REQUEST_LIMITS } from '@travelapp/core';

/**
 * Tranzit: the visas / residence permits the traveller holds for this trip (country codes
 * only, encrypted on the trip). `null` clears the answer.
 */
export async function saveHeldVisasAction(
  id: string,
  locale: string,
  value: { visas: string[]; residence: string[]; none: boolean } | null,
): Promise<{ ok: boolean }> {
  const user = await getCurrentUser();
  if (!user || !(await withinLimit(REQUEST_LIMITS.trips, `user:${user.id}`))) return { ok: false };
  const held = value === null ? null : parseHeldVisasInput(value);
  if (value !== null && !held) return { ok: false };
  const ok = await tripRepo.setTripHeldVisas(getPrisma(), user.id, id, held);
  if (ok) revalidatePath(`/${isLocale(locale) ? locale : 'az'}/trips/${id}`);
  return { ok: !!ok };
}
