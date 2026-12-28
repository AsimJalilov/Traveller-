import { HOLIDAY_KINDS } from '@travelapp/core';
import { getPrisma, holidayRepo, notificationRepo } from '@travelapp/db';
import type { Locale, Messages } from '@travelapp/i18n';
import { HolidayReminderToggle, type ReminderToggleLabels } from './reminder-toggle';

export function reminderLabels(h: Messages['holidays']): ReminderToggleLabels {
  return {
    remindSwitch: h.remindSwitch,
    remindHint: h.remindHint,
    remindKinds: h.remindKinds,
    remindAll: h.remindAll,
    remindSaved: h.remindSaved,
    remindError: h.remindError,
    remindNoChannel: h.remindNoChannel,
    remindChannelsLink: h.remindChannelsLink,
    kinds: HOLIDAY_KINDS.map((k) => ({ id: k, label: h.kind[k] })),
  };
}

/** Server wrapper: loads the saved pref and whether any channel exists. */
export async function HolidayReminderBox({
  t,
  locale,
  userId,
  idPrefix,
}: {
  t: Messages;
  locale: Locale;
  userId: string;
  idPrefix?: string;
}) {
  const db = getPrisma();
  const [pref, status] = await Promise.all([
    holidayRepo.getReminderPref(db, userId).catch(() => ({ enabled: false, kinds: [] })),
    notificationRepo
      .notificationStatus(db, userId)
      .catch(() => ({ telegram: false, email: true, pushCount: 0 })),
  ]);
  return (
    <HolidayReminderToggle
      labels={reminderLabels(t.holidays)}
      initial={pref}
      noChannel={!status.telegram && !status.email && status.pushCount === 0}
      channelsHref={`/${locale}/profile#notifications`}
      idPrefix={idPrefix}
    />
  );
}
