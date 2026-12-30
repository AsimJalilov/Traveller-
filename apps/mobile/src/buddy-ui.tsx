import { Linking, View } from 'react-native';
import { Text } from './themed-text';
import type { Contact, PlanCard } from './api-core';
import { useI18n } from './i18n';
import { countryName, format, formatDate, plural, type Locale } from './i18n-core';
import { colors } from './theme';
import { Card, styles } from './ui';

export function placeLabel(locale: Locale, code: string, city: string | null): string {
  const country = countryName(locale, code);
  return city ? `${city}, ${country}` : country;
}

export function PlanSummary({ plan }: { plan: PlanCard }) {
  const { t, locale } = useI18n();
  const p = t.buddy.plans;
  return (
    <Card style={{ gap: 6 }}>
      <Text style={{ fontSize: 17, fontWeight: '600', color: colors.text }}>
        {placeLabel(locale, plan.destinationCode, plan.city)}
      </Text>
      <Text style={styles.muted}>
        {`${formatDate(locale, plan.startDate)} – ${formatDate(locale, plan.endDate)}`}
      </Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
        <Text style={{ color: colors.brand, fontWeight: '600' }}>
          {plural(locale, p.spotsLeft, plan.spotsLeft)}
        </Text>
        {plan.budgetUsd ? (
          <Text style={{ color: colors.text }}>
            {format(p.budget, { amount: `$${plan.budgetUsd}` })}
          </Text>
        ) : null}
      </View>
      <Text style={[styles.muted, { fontSize: 13 }]}>
        {`${plan.owner.displayName ?? '—'} · ${p.verified}`}
      </Text>
    </Card>
  );
}

/** Contact details, shown only once a join request is accepted. */
export function ContactCard({ contact }: { contact: Contact }) {
  const { t } = useI18n();
  const d = t.buddy.detail;
  const link = (label: string, value: string, url: string) => (
    <Text
      accessibilityRole="link"
      onPress={() => void Linking.openURL(url)}
      style={{ color: colors.brand, fontWeight: '600' }}
    >
      {`${label}: ${value}`}
    </Text>
  );
  return (
    <Card style={{ gap: 6 }}>
      <Text style={{ fontWeight: '700', color: colors.text }}>
        {`${d.contacts} · ${contact.displayName ?? '—'}`}
      </Text>
      {contact.phone ? link(d.phone, contact.phone, `tel:${contact.phone}`) : null}
      {contact.email ? link(d.email, contact.email, `mailto:${contact.email}`) : null}
      <Text style={[styles.muted, { fontSize: 13 }]}>{d.contactsHint}</Text>
    </Card>
  );
}

/** "4.5 · 3 ratings", or null when the member has none yet. */
export function ratingLabel(
  locale: Locale,
  msg: Parameters<typeof plural>[1],
  r: { average: number; count: number } | null | undefined,
): string | null {
  if (!r) return null;
  const average = new Intl.NumberFormat(locale, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(r.average);
  return `★ ${plural(locale, msg, r.count, { average })}`;
}
