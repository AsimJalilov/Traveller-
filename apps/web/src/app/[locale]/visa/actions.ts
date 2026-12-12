'use server';
import { revalidatePath } from 'next/cache';
import { checklistRepo, getPrisma } from '@travelapp/db';
import { getCurrentUser } from '@/lib/auth/session';

/** Tick/untick one item for the signed-in user. Guests get { ok: false }. */
export async function setChecklistItem(itemId: string, checked: boolean): Promise<{ ok: boolean }> {
  const user = await getCurrentUser();
  if (!user || typeof itemId !== 'string' || itemId.length > 40) return { ok: false };
  const ok = await checklistRepo.setItemChecked(getPrisma(), user.id, itemId, checked === true);
  if (ok) revalidatePath('/[locale]/visa', 'page');
  return { ok };
}

export async function resetChecklist(checklistId: string): Promise<{ ok: boolean }> {
  const user = await getCurrentUser();
  if (!user || typeof checklistId !== 'string' || checklistId.length > 40) return { ok: false };
  await checklistRepo.resetProgress(getPrisma(), user.id, checklistId);
  revalidatePath('/[locale]/visa', 'page');
  return { ok: true };
}
