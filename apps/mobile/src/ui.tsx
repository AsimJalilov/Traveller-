import { useRouter } from 'expo-router';
import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import type { VisaType } from './api-core';
import { useI18n } from './i18n';
import { colors, radius, visaColors } from './theme';

export function Card({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function VisaBadge({ type }: { type: VisaType }) {
  const { t } = useI18n();
  const c = visaColors[type];
  return (
    <View style={[styles.badge, { backgroundColor: c.bg }]}>
      <Text style={[styles.badgeText, { color: c.text }]}>{t.visaType[type]}</Text>
    </View>
  );
}

export function Button({
  label,
  onPress,
  kind = 'primary',
  disabled,
  busy,
}: {
  label: string;
  onPress: () => void;
  kind?: 'primary' | 'secondary' | 'danger';
  disabled?: boolean;
  busy?: boolean;
}) {
  const primary = kind !== 'secondary';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: disabled || busy, busy }}
      disabled={disabled || busy}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        primary ? styles.buttonPrimary : styles.buttonSecondary,
        kind === 'danger' && { backgroundColor: colors.danger },
        (pressed || disabled) && { opacity: 0.7 },
      ]}
    >
      {busy ? (
        <ActivityIndicator color={primary ? '#fff' : colors.brand} />
      ) : (
        <Text style={[styles.buttonText, { color: primary ? '#fff' : colors.brand }]}>{label}</Text>
      )}
    </Pressable>
  );
}

export function Chip({
  label,
  selected,
  onPress,
  radio,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  /** Part of a single-choice group: announced as a radio button, checked when selected. */
  radio?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole={radio ? 'radio' : 'button'}
      accessibilityState={radio ? { checked: selected } : { selected }}
      onPress={onPress}
      style={[styles.chip, selected && styles.chipSelected]}
      hitSlop={6}
    >
      <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{label}</Text>
    </Pressable>
  );
}

export function Notice({ text, tone = 'warn' }: { text: string; tone?: 'warn' | 'error' }) {
  return (
    <View
      accessibilityRole="alert"
      style={[styles.notice, tone === 'error' && { backgroundColor: '#fdecec' }]}
    >
      <Text style={{ color: tone === 'error' ? colors.danger : colors.warnText, lineHeight: 20 }}>
        {text}
      </Text>
    </View>
  );
}

export function Loading() {
  const { t } = useI18n();
  return (
    <View style={styles.center} accessibilityLabel={t.mobile.common.loading}>
      <ActivityIndicator size="large" color={colors.brand} />
    </View>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  const { t } = useI18n();
  return (
    <View style={[styles.center, { padding: 24, gap: 16 }]}>
      <Text style={{ color: colors.muted, textAlign: 'center', lineHeight: 22 }}>{message}</Text>
      <Button label={t.mobile.common.retry} onPress={onRetry} kind="secondary" />
    </View>
  );
}

export const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.card,
    borderRadius: radius,
    padding: 16,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  badge: { alignSelf: 'flex-start', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  badgeText: { fontSize: 13, fontWeight: '600' },
  button: {
    minHeight: 48,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  buttonPrimary: { backgroundColor: colors.brand },
  buttonSecondary: { backgroundColor: colors.brandSoft },
  buttonText: { fontSize: 16, fontWeight: '600' },
  chip: {
    minHeight: 44,
    justifyContent: 'center',
    borderRadius: 999,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
  },
  chipSelected: { backgroundColor: colors.brand, borderColor: colors.brand },
  chipText: { color: colors.text, fontWeight: '500' },
  chipTextSelected: { color: '#fff' },
  notice: { backgroundColor: colors.warnBg, borderRadius: 12, padding: 12 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingHorizontal: 14,
    fontSize: 16,
    color: colors.text,
    backgroundColor: colors.card,
  },
  label: { fontSize: 14, fontWeight: '600', color: colors.text, marginBottom: 6 },
  h1: { fontSize: 24, fontWeight: '700', color: colors.text },
  muted: { color: colors.muted, lineHeight: 20 },
});

/** Shown on screens that need an account. */
export function SignInPrompt() {
  const { t } = useI18n();
  const router = useRouter();
  return (
    <View style={{ padding: 16 }}>
      <Card style={{ gap: 14 }}>
        <Text style={styles.muted}>{t.mobile.common.signInNeeded}</Text>
        <Button label={t.mobile.profile.signIn} onPress={() => router.push('/sign-in')} />
      </Card>
    </View>
  );
}

export function Toggle({
  label,
  value,
  onChange,
  variant = 'checkbox',
  description,
  disabled = false,
}: {
  label: string;
  value: boolean;
  onChange: (v: boolean) => void;
  /** `switch`: on/off setting (screen readers say "on/off"); `checkbox`: a tick. */
  variant?: 'checkbox' | 'switch';
  description?: string;
  disabled?: boolean;
}) {
  const isSwitch = variant === 'switch';
  return (
    <Pressable
      accessibilityRole={isSwitch ? 'switch' : 'checkbox'}
      accessibilityState={{ checked: value, disabled }}
      accessibilityHint={description}
      disabled={disabled}
      onPress={() => onChange(!value)}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        minHeight: 44,
        opacity: disabled ? 0.55 : 1,
      }}
    >
      {isSwitch ? null : (
        <View
          style={{
            width: 24,
            height: 24,
            borderRadius: 6,
            borderWidth: 2,
            borderColor: value ? colors.brand : colors.border,
            backgroundColor: value ? colors.brand : colors.card,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {value ? <Text style={{ color: '#fff', fontWeight: '700' }}>{'✓'}</Text> : null}
        </View>
      )}
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ color: colors.text, fontSize: 16 }}>{label}</Text>
        {description ? <Text style={[styles.muted, { fontSize: 13 }]}>{description}</Text> : null}
      </View>
      {isSwitch ? (
        <View
          style={{
            width: 50,
            height: 30,
            borderRadius: 15,
            padding: 3,
            backgroundColor: value ? colors.brand : colors.border,
            alignItems: value ? 'flex-end' : 'flex-start',
          }}
        >
          <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: '#fff' }} />
        </View>
      ) : null}
    </Pressable>
  );
}

/** − value + with 44 px buttons; the value is announced when it changes. */
export function Stepper({
  label,
  value,
  min,
  max,
  onChange,
  decreaseLabel,
  increaseLabel,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
  decreaseLabel: string;
  increaseLabel: string;
}) {
  const btn = (text: string, a11y: string, disabled: boolean, next: number) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={a11y}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={() => onChange(next)}
      hitSlop={4}
      style={({ pressed }) => [
        stepperStyles.button,
        (pressed || disabled) && { opacity: disabled ? 0.4 : 0.7 },
      ]}
    >
      <Text style={stepperStyles.buttonText}>{text}</Text>
    </Pressable>
  );
  return (
    <View style={{ flex: 1 }}>
      <Text style={styles.label}>{label}</Text>
      <View style={stepperStyles.row}>
        {btn('−', decreaseLabel, value <= min, Math.max(min, value - 1))}
        <Text
          accessibilityLiveRegion="polite"
          accessibilityLabel={`${label}: ${value}`}
          style={stepperStyles.value}
        >
          {value}
        </Text>
        {btn('+', increaseLabel, value >= max, Math.min(max, value + 1))}
      </View>
    </View>
  );
}

const stepperStyles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    padding: 2,
    backgroundColor: colors.card,
  },
  button: {
    width: 44,
    height: 44,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.brandSoft,
  },
  buttonText: { fontSize: 22, fontWeight: '600', color: colors.brand },
  value: {
    flex: 1,
    textAlign: 'center',
    fontSize: 18,
    fontWeight: '700',
    color: colors.text,
    fontVariant: ['tabular-nums'],
  },
});
