'use server';
import { HOLIDAY_KINDS } from '@travelapp/core';
import { getPrisma, holidayRepo } from '@travelapp/db';
import { getCurrentUser } from '@/lib/auth/session';

/** Reminder switch + kinds (signed in). Returns the saved state, or null when it failed. */
export async function saveHolidayReminders(input: {
  enabled: boolean;
  kinds: string[];
}): Promise<{ enabled: boolean; kinds: string[] } | null> {
  const user = await getCurrentUser();
  if (!user) return null;
  const kinds = Array.isArray(input.kinds)
    ? input.kinds.filter((k) => (HOLIDAY_KINDS as readonly string[]).includes(k))
    : [];
  try {
    return await holidayRepo.setReminderPref(getPrisma(), user.id, {
      enabled: input.enabled === true,
      // Every kind ticked = "all".
      kinds: kinds.length === HOLIDAY_KINDS.length ? [] : kinds,
    });
  } catch {
    return null;
  }
}
