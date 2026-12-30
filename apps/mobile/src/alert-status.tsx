import { Text } from './themed-text';
import type { Alert } from './api-core';
import { useI18n } from './i18n';
import { colors } from './theme';

export function AlertStatus({ alert }: { alert: Alert }) {
  const { t } = useI18n();
  const reached = alert.lastPriceCents !== null && alert.lastPriceCents <= alert.maxPriceCents;
  const label = !alert.active
    ? t.alerts.list.paused
    : reached
      ? t.alerts.list.reached
      : t.alerts.list.active;
  const color = !alert.active ? colors.muted : reached ? colors.success : colors.brand;
  return <Text style={{ color, fontWeight: '600', fontSize: 13 }}>{label}</Text>;
}
