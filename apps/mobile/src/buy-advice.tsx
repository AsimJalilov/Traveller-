import Ionicons from '@expo/vector-icons/Ionicons';
import { useState, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { Text } from './themed-text';
import type { BuyAdvice, BuyAdviceState } from './api-core';
import { useI18n } from './i18n';
import { colors, visaColors, themed } from './theme';
import { useRouter } from 'expo-router';
import { Card, ErrorState, Notice, styles } from './ui';

type IconName = keyof typeof Ionicons.glyphMap;

/** Icon + word + tone per state; the word is always shown (never colour only). */
const STATE: Record<BuyAdviceState, { icon: IconName; bg: string; text: string; border?: string }> =
  themed(() => ({
    buy: { icon: 'cart-outline', bg: visaColors.visa_free.bg, text: colors.success },
    wait: { icon: 'hourglass-outline', bg: colors.warnBg, text: colors.warnText },
    normal: { icon: 'remove-outline', bg: colors.brandSoft, text: colors.brand },
    unknown: {
      icon: 'help-circle-outline',
      bg: colors.bg,
      text: colors.muted,
      border: colors.border,
    },
  }));

const REASON_ICON: Record<string, IconName> = {
  belowUsual: 'trending-down-outline',
  falling: 'trending-down-outline',
  aboveUsual: 'trending-up-outline',
  rising: 'trending-up-outline',
  routeRises: 'trending-up-outline',
  nearDeparture: 'calendar-outline',
  daysLeft: 'calendar-outline',
  lowestSeen: 'ribbon-outline',
  fewChecks: 'bar-chart-outline',
  noPrices: 'bar-chart-outline',
  nearUsual: 'remove-outline',
};

/** Badge; `chip` = white chip for the dark deal card. */
export function BuyAdviceBadge({
  state,
  label,
  chip = false,
  large = false,
}: {
  state: BuyAdviceState;
  label: string;
  chip?: boolean;
  large?: boolean;
}) {
  const s = STATE[state];
  return (
    <View
      style={{
        alignSelf: 'flex-start',
        flexDirection: 'row',
        flexWrap: 'wrap',
        maxWidth: '100%',
        alignItems: 'center',
        gap: 6,
        borderRadius: 999,
        paddingHorizontal: large ? 12 : 10,
        paddingVertical: large ? 6 : 3,
        backgroundColor: chip ? colors.card : s.bg,
        borderWidth: !chip && s.border ? 1 : 0,
        borderColor: s.border,
      }}
    >
      <Ionicons
        importantForAccessibility="no"
        accessibilityElementsHidden
        name={s.icon}
        size={large ? 20 : 14}
        color={s.text}
      />
      <Text
        style={{
          color: chip ? colors.text : s.text,
          fontWeight: '700',
          fontSize: large ? 16 : 12,
          flexShrink: 1,
        }}
      >
        {label}
      </Text>
    </View>
  );
}

/** Full panel (alert and trip screens): badge, reasons, footnote, disclaimer, how, switch. */
export function BuyAdvicePanel({
  advice,
  paused = false,
  switchSlot,
}: {
  advice: BuyAdvice;
  paused?: boolean;
  switchSlot?: ReactNode;
}) {
  const { t } = useI18n();
  const b = t.buyAdvice;
  const [open, setOpen] = useState(false);
  const [first, ...rest] = advice.display.reasons;
  const label = b.state[advice.state];
  return (
    <Card style={{ gap: 10 }}>
      <Text
        accessibilityRole="header"
        style={{ color: colors.muted, fontSize: 12, fontWeight: '700', letterSpacing: 0.6 }}
      >
        {b.title.toUpperCase()}
      </Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
        <BuyAdviceBadge state={advice.state} label={label} large />
        {paused ? <Text style={styles.muted}>{`· ${b.paused}`}</Text> : null}
      </View>
      {first ? (
        <Text style={{ color: colors.text, fontSize: 16, fontWeight: '600' }}>{first}</Text>
      ) : null}
      {rest.map((text, i) => (
        <View key={text} style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start' }}>
          <Ionicons
            importantForAccessibility="no"
            accessibilityElementsHidden
            name={REASON_ICON[advice.reasons[i + 1]?.code ?? ''] ?? 'information-circle-outline'}
            size={16}
            color={colors.muted}
            style={{ marginTop: 2 }}
          />
          <Text style={[styles.muted, { flex: 1 }]}>{text}</Text>
        </View>
      ))}
      <Text style={{ color: colors.muted, fontSize: 12 }}>{advice.display.footnote}</Text>
      <View style={{ flexDirection: 'row', gap: 6, alignItems: 'flex-start' }}>
        <Ionicons
          importantForAccessibility="no"
          accessibilityElementsHidden
          name="information-circle-outline"
          size={14}
          color={colors.muted}
          style={{ marginTop: 1 }}
        />
        <Text style={{ color: colors.muted, fontSize: 12, flex: 1 }}>{b.disclaimer}</Text>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen((v) => !v)}
        style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 6 }}
      >
        <Text style={{ color: colors.brand, fontWeight: '700' }}>{b.howTitle}</Text>
        <Ionicons
          importantForAccessibility="no"
          accessibilityElementsHidden
          name={open ? 'chevron-up' : 'chevron-down'}
          size={16}
          color={colors.brand}
        />
      </Pressable>
      {open ? (
        <View style={{ gap: 4 }}>
          {Object.values(b.how).map((line) => (
            <Text key={line} style={styles.muted}>{`• ${line}`}</Text>
          ))}
        </View>
      ) : null}
      {switchSlot ? (
        <View style={{ borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 6 }}>
          {switchSlot}
        </View>
      ) : null}
    </Card>
  );
}

/** The advice could not be worked out: one line + retry inside the panel area. */
export function BuyAdviceErrorCard({ onRetry }: { onRetry: () => void }) {
  const { t } = useI18n();
  return (
    <Card style={{ gap: 6 }}>
      <Text style={{ color: colors.muted, fontSize: 12, fontWeight: '700' }}>
        {t.buyAdvice.title.toUpperCase()}
      </Text>
      <ErrorState message={t.buyAdvice.error} onRetry={onRetry} />
    </Card>
  );
}

/** No notification channel: the buy message cannot arrive. Links to the profile channels. */
export function BuyAdviceNoChannel() {
  const { t } = useI18n();
  const router = useRouter();
  return (
    <View style={{ gap: 4 }}>
      <Notice text={t.trips.reminders.noChannel} />
      <Pressable
        accessibilityRole="link"
        onPress={() => router.push('/profile')}
        style={{ minHeight: 44, justifyContent: 'center' }}
      >
        <Text style={{ color: colors.brand, fontWeight: '700' }}>{t.trips.reminders.channels}</Text>
      </Pressable>
    </View>
  );
}
