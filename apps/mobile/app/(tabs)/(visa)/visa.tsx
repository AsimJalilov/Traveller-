import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { ScrollView } from 'react-native';
import { Text } from '@/themed-text';
import { errorMessageKey, type ChecklistSummary } from '@/api-core';
import { useI18n } from '@/i18n';
import { countryName, format, plural } from '@/i18n-core';
import { useSession } from '@/session';
import { flagEmoji } from '@/deal-card';
import { semantic, textStyle } from '@/theme';
import { ErrorState, ListRow, ListSection, Loading, styles } from '@/ui';

export default function VisaTab() {
  const { t, locale } = useI18n();
  const session = useSession();
  const router = useRouter();
  const [items, setItems] = useState<ChecklistSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setItems((await session.features.checklists(session.passport, locale)).items);
    } catch (e) {
      setError(t.mobile.common[errorMessageKey(e) ?? 'networkError']);
    }
  }, [session.features, session.passport, locale, t]);

  // Reload when coming back from a checklist, so progress is fresh.
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  if (error && !items) return <ErrorState message={error} onRetry={() => void load()} />;
  if (!items) return <Loading />;

  // Large title "Viza" is the tab header; rows instead of stacked buttons and cards (S8).
  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={{ padding: 16, gap: 24, paddingBottom: 32 }}
    >
      <Text style={[textStyle.subhead, { color: semantic.secondaryLabel }]}>
        {format(t.visa.indexSubtitle, { passport: countryName(locale, session.passport) })}
      </Text>
      {session.config?.transitCheckEnabled ? (
        <ListSection>
          <ListRow
            title={t.transit.hub.row}
            subtitle={t.transit.hub.subtitle}
            icon={<Ionicons name="swap-horizontal-outline" size={17} color={semantic.tint} />}
            onPress={() => router.push('/transit')}
          />
        </ListSection>
      ) : null}
      {session.me ? (
        <ListSection>
          <ListRow
            title={t.visaGuide.applications.title}
            icon={<Ionicons name="document-text-outline" size={17} color={semantic.tint} />}
            onPress={() => router.push('/visa/applications')}
          />
          <ListRow
            title={t.mobile.reminders.myReminders}
            icon={<Ionicons name="alarm-outline" size={17} color={semantic.tint} />}
            onPress={() => router.push('/reminders')}
          />
        </ListSection>
      ) : null}
      {items.length === 0 ? (
        <Text style={styles.muted}>{t.visa.indexEmpty}</Text>
      ) : (
        <ListSection title={t.visa.listsTitle}>
          {items.map((item) => (
            <ListRow
              key={item.destinationCode}
              title={item.name}
              icon={<Text style={{ fontSize: 18 }}>{flagEmoji(item.destinationCode)}</Text>}
              subtitle={plural(locale, t.visa.items, item.itemCount)}
              value={
                item.progress && item.progress.done > 0
                  ? format(t.visa.progress, {
                      done: item.progress.done,
                      total: item.progress.total,
                    })
                  : undefined
              }
              onPress={() => router.push({ pathname: '/visa/[slug]', params: { slug: item.slug } })}
            />
          ))}
        </ListSection>
      )}
    </ScrollView>
  );
}
