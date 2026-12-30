import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { Linking, Pressable, View } from 'react-native';
import { Text } from './themed-text';
import type { CountryDetail, PassportRule, TripPassportCheck } from './api-core';
import { useI18n } from './i18n';
import { format, formatDate, plural, type Locale, type Messages } from './i18n-core';
import { colors, themed } from './theme';
import { Card, styles } from './ui';

type Tp = Messages['passportValidity'];

/** "Girişdən sonra 6 ay etibarlı olmalıdır" / "Bütün səfər boyu etibarlı olmalıdır". */
export function ruleReason(tp: Tp, r: Pick<PassportRule, 'basis' | 'extraMonths'>) {
  if (r.basis === 'departure' && r.extraMonths === 0) return tp.reason.stay;
  return format(tp.reason[r.basis], { m: r.extraMonths });
}

export const latestDayText = (
  tp: Tp,
  locale: Locale,
  basis: 'arrival' | 'departure',
  day: string,
) => format(basis === 'arrival' ? tp.goBy : tp.returnBy, { date: formatDate(locale, day) });

const hostOf = (url: string) => url.replace(/^https?:\/\/(www\.)?/, '').split('/')[0] ?? url;

export function SourceLink({ tp, url }: { tp: Tp; url: string }) {
  return (
    <Pressable
      accessibilityRole="link"
      onPress={() => void Linking.openURL(url)}
      style={{ minHeight: 44, justifyContent: 'center' }}
    >
      <Text
        style={{ color: colors.brand, fontWeight: '600' }}
      >{`${tp.source} · ${hostOf(url)}`}</Text>
    </Pressable>
  );
}

function TextLink({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="link"
      onPress={onPress}
      style={{ minHeight: 44, justifyContent: 'center' }}
    >
      <Text style={{ color: colors.brand, fontWeight: '600' }}>{label}</Text>
    </Pressable>
  );
}

const TONE = themed(() => ({
  bad: { bg: colors.dangerBg, fg: colors.dangerText, icon: 'warning-outline' as const },
  warn: { bg: colors.warnBg, fg: colors.warnText, icon: 'time-outline' as const },
  ok: { bg: colors.card, fg: colors.success, icon: 'checkmark-circle-outline' as const },
  neutral: { bg: colors.subtle, fg: colors.text, icon: 'information-circle-outline' as const },
}));

function StatusLine({ tone, text }: { tone: keyof typeof TONE; text: string }) {
  const c = TONE[tone];
  return (
    <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start' }}>
      <Ionicons name={c.icon} size={18} color={c.fg} />
      <Text style={{ flex: 1, color: c.fg, fontWeight: '600', lineHeight: 20 }}>{text}</Text>
    </View>
  );
}

/** Country screen: "Pasport tələbi" block. */
export function CountryPassportBlock({
  country,
  signedIn,
}: {
  country: CountryDetail;
  signedIn: boolean;
}) {
  const { t, locale } = useI18n();
  const router = useRouter();
  const tp = t.passportValidity;
  const rule = country.passportRule ?? null;
  const check = country.passportCheck ?? null;
  if (country.code === country.passport) return null;
  if (!rule) {
    return (
      <Card style={{ gap: 6, backgroundColor: TONE.neutral.bg }}>
        <Text style={styles.label} accessibilityRole="header">
          {tp.blockTitle}
        </Text>
        {check?.status === 'expired' ? <StatusLine tone="bad" text={tp.expired} /> : null}
        <StatusLine tone="neutral" text={tp.noRule} />
        {country.rule?.sourceUrl ? <SourceLink tp={tp} url={country.rule.sourceUrl} /> : null}
      </Card>
    );
  }
  const s = check?.status;
  const tone = s === 'blocked' || s === 'expired' ? 'bad' : s === 'soon' ? 'warn' : null;
  return (
    <Card style={{ gap: 6, backgroundColor: tone ? TONE[tone].bg : colors.card }}>
      <Text style={styles.label} accessibilityRole="header">
        {tp.blockTitle}
      </Text>
      {s === 'blocked' ? <StatusLine tone="bad" text={tp.blocked} /> : null}
      {s === 'expired' ? <StatusLine tone="bad" text={tp.expired} /> : null}
      {(s === 'ok' || s === 'soon') && check?.latestDay ? (
        <StatusLine
          tone={s === 'soon' ? 'warn' : 'ok'}
          text={`${format(tp.okCountry, {
            when: latestDayText(tp, locale, rule.basis, check.latestDay),
          })}${s === 'soon' ? ` · ${tp.soonSuffix}` : ''}`}
        />
      ) : null}
      <Text style={{ color: colors.text, lineHeight: 20 }}>
        {ruleReason(tp, rule)}
        {rule.blankPages ? ` · ${format(tp.blankPages, { n: rule.blankPages })}` : ''}
      </Text>
      {rule.idCardAccepted ? <Text style={{ color: colors.text }}>{tp.idCard}</Text> : null}
      <SourceLink tp={tp} url={rule.sourceUrl} />
      {signedIn && s === 'no_expiry' ? (
        <TextLink label={tp.addDateCheck} onPress={() => router.push('/profile')} />
      ) : null}
      <Text style={[styles.muted, { fontSize: 12 }]}>{tp.disclaimer}</Text>
    </Card>
  );
}

/** Full sentence for a trip check (notice text and chip label). */
export function tripCheckSentence(tp: Tp, locale: Locale, c: TripPassportCheck): string {
  const day = (d: string | null) => (d ? formatDate(locale, d) : '');
  switch (c.status) {
    case 'fails':
      return format(tp.tripFails, { required: day(c.requiredUntil), expiry: day(c.expiresOn) });
    case 'ends_during_trip':
      return format(tp.tripEnds, { expiry: day(c.expiresOn) });
    case 'expired':
      return tp.expired;
    case 'tight':
      return format(tp.tripTight, { n: c.marginDays ?? 0 });
    case 'ok':
      return format(tp.tripOk, { required: day(c.requiredUntil) });
    case 'no_rule':
      return tp.noRuleTrip;
    case 'no_expiry':
      return tp.tripAddDate;
  }
}

const PROBLEM = new Set(['fails', 'ends_during_trip', 'expired']);

/** Trip list chip: problems (warning) and tight (clock) only. */
export function TripPassportChip({ check }: { check: TripPassportCheck | undefined }) {
  const { t, locale } = useI18n();
  if (!check || (!PROBLEM.has(check.status) && check.status !== 'tight')) return null;
  const problem = PROBLEM.has(check.status);
  return (
    <View
      accessible
      accessibilityLabel={tripCheckSentence(t.passportValidity, locale, check)}
      style={[
        styles.badge,
        {
          flexDirection: 'row',
          gap: 4,
          alignItems: 'center',
          backgroundColor: problem ? colors.warnBg : colors.subtle,
        },
      ]}
    >
      <Ionicons
        name={problem ? 'warning-outline' : 'time-outline'}
        size={13}
        color={problem ? colors.warnText : colors.text}
      />
      <Text style={[styles.badgeText, { color: problem ? colors.warnText : colors.text }]}>
        {t.passportValidity.chip}
      </Text>
    </View>
  );
}

/** Trip screen card under the visa warning. */
export function TripPassportCard({ check }: { check: TripPassportCheck | undefined }) {
  const { t, locale } = useI18n();
  const router = useRouter();
  const tp = t.passportValidity;
  if (!check) return null;
  const text = tripCheckSentence(tp, locale, check);
  if (check.status === 'no_expiry')
    return <TextLink label={text} onPress={() => router.push('/profile')} />;
  if (check.status === 'ok') return <StatusLine tone="ok" text={text} />;
  if (check.status === 'no_rule')
    return (
      <View style={{ backgroundColor: TONE.neutral.bg, borderRadius: 12, padding: 12 }}>
        <StatusLine tone="neutral" text={text} />
      </View>
    );
  const problem = PROBLEM.has(check.status);
  return (
    <View
      accessibilityRole={problem ? 'alert' : undefined}
      style={{
        backgroundColor: problem ? colors.warnBg : colors.subtle,
        borderRadius: 12,
        padding: 12,
        gap: 4,
      }}
    >
      <Text
        style={{
          color: problem ? colors.warnText : colors.text,
          fontWeight: '600',
          lineHeight: 20,
        }}
      >
        {text}
      </Text>
      {check.rule ? <Text style={{ color: colors.text }}>{ruleReason(tp, check.rule)}</Text> : null}
      {check.idCardOk ? <Text style={{ color: colors.text }}>{tp.idCard}</Text> : null}
      {check.rule ? <SourceLink tp={tp} url={check.rule.sourceUrl} /> : null}
      <TextLink label={tp.title} onPress={() => router.push('/passport')} />
      <Text style={[styles.muted, { fontSize: 12 }]}>{tp.disclaimer}</Text>
    </View>
  );
}

/** Explore banner: ≥ 1 blocked country or expired. */
export function PassportBanner({ blocked, expired }: { blocked: number; expired: boolean }) {
  const { t, locale } = useI18n();
  const router = useRouter();
  const tp = t.passportValidity;
  if (!expired && blocked < 1) return null;
  const text = expired ? tp.expired : plural(locale, tp.banner, blocked);
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={`${text}. ${tp.seeList}`}
      onPress={() => router.push('/passport')}
      style={{ backgroundColor: colors.warnBg, borderRadius: 12, padding: 12, gap: 2 }}
    >
      <Text style={{ color: colors.warnText, fontWeight: '700' }}>{text}</Text>
      <Text style={{ color: colors.warnText, textDecorationLine: 'underline', fontWeight: '600' }}>
        {tp.seeList}
      </Text>
    </Pressable>
  );
}
