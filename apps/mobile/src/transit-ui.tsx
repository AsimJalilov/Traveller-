import { Linking, Pressable, View } from 'react-native';
import { Text } from '@/themed-text';
import { AppIcon } from '@/app-icon';
import { useI18n } from '@/i18n';
import { colors, semantic, textStyle } from '@/theme';
import { Card, Chip, styles } from '@/ui';
import {
  RESIDENCE_CODES,
  VISA_CODES,
  type HeldVisas,
  type TransitResultView,
  type TransitRow,
  type TransitVerdict,
} from '@/transit-api';

function look(v: TransitVerdict) {
  switch (v) {
    case 'visa_required':
      return {
        bg: colors.dangerBg,
        fg: colors.dangerText,
        ion: 'close-circle' as const,
        sf: 'xmark.circle.fill' as const,
      };
    case 'eta_required':
      return {
        bg: colors.warnBg,
        fg: colors.warnText,
        ion: 'document-text' as const,
        sf: 'doc.text.fill' as const,
      };
    case 'conditional':
      return {
        bg: colors.warnBg,
        fg: colors.warnText,
        ion: 'alert-circle' as const,
        sf: 'exclamationmark.triangle.fill' as const,
      };
    case 'ok':
      return {
        bg: colors.successBg,
        fg: colors.success,
        ion: 'shield-checkmark' as const,
        sf: 'checkmark.shield.fill' as const,
      };
    default:
      return {
        bg: colors.subtle,
        fg: colors.muted,
        ion: 'information-circle' as const,
        sf: 'info.circle.fill' as const,
      };
  }
}

/** Verdict pill: icon + word, never colour alone. `compact` never shows "ok". */
export function TransitBadge({
  verdict,
  label,
  compact,
}: {
  verdict: TransitVerdict;
  label: string;
  compact?: boolean;
}) {
  if (compact && verdict === 'ok') return null;
  const p = look(verdict);
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        backgroundColor: p.bg,
        borderRadius: 999,
        paddingHorizontal: 10,
        paddingVertical: 4,
        alignSelf: 'flex-start',
        maxWidth: '100%',
      }}
    >
      <AppIcon sf={p.sf} ion={p.ion} size={14} color={p.fg} />
      <Text style={[textStyle.footnote, { color: p.fg, fontWeight: '600', flexShrink: 1 }]}>
        {label}
      </Text>
    </View>
  );
}

function Link({ label, url }: { label: string; url: string }) {
  return (
    <Pressable
      accessibilityRole="link"
      onPress={() => void Linking.openURL(url)}
      style={{ minHeight: 44, justifyContent: 'center' }}
    >
      <Text style={[textStyle.subhead, { color: semantic.tint, fontWeight: '600' }]}>{label}</Text>
    </Pressable>
  );
}

function Row({ r, source }: { r: TransitRow; source: string }) {
  if (r.skipped) return <Text style={styles.muted}>{`${r.title} — ${r.skipped}`}</Text>;
  const line = (s: string) => (
    <Text key={s} style={[textStyle.subhead, { color: semantic.label }]}>
      {s}
    </Text>
  );
  return (
    <Card style={{ gap: 6 }}>
      <Text style={[textStyle.headline, { color: semantic.label }]}>
        {r.sliceLabel ? `${r.sliceLabel} · ${r.title}` : r.title}
      </Text>
      {r.layoverText ? <Text style={styles.muted}>{r.layoverText}</Text> : null}
      <Text style={styles.muted}>{r.scenarioText}</Text>
      <TransitBadge verdict={r.verdict} label={r.verdictText} />
      {r.reasons.map((x) => line(`• ${x}`))}
      {r.conditions ? line(r.conditions) : null}
      {r.maxHours ? line(r.maxHours) : null}
      {r.exemption ? line(r.exemption) : null}
      {r.alternate ? line(r.alternate) : null}
      {r.eta ? <Link label={r.eta.label} url={r.eta.url} /> : null}
      {r.sourceUrl ? <Link label={source} url={r.sourceUrl} /> : null}
    </Card>
  );
}

/** Per-connection result, the same words as the web (worded by the server). */
export function TransitResultList({ view }: { view: TransitResultView }) {
  const { t } = useI18n();
  return (
    <View style={{ gap: 12 }}>
      {view.verdict && view.verdictText ? (
        <View style={{ gap: 4 }}>
          <TransitBadge verdict={view.verdict} label={view.verdictText} />
          <Text style={styles.muted}>{view.connectionsText}</Text>
        </View>
      ) : null}
      {view.rows.length === 0 ? <Text style={styles.muted}>{t.transit.noConnections}</Text> : null}
      {view.rows.map((r, i) => (
        <Row key={`${r.slice}-${r.airport}-${i}`} r={r} source={t.transit.source} />
      ))}
      <Text style={[textStyle.footnote, { color: semantic.secondaryLabel }]}>
        {view.disclaimer}
      </Text>
    </View>
  );
}

/** Held-visa chips (multi-select) + "Heç biri". Country codes only. */
export function HeldVisaChips({
  value,
  onChange,
}: {
  value: HeldVisas;
  onChange: (v: HeldVisas) => void;
}) {
  const { t } = useI18n();
  const names: Record<string, string> = { ...t.visaList.visaNames, EEA: t.transit.held.EEA };
  const toggle = (key: 'visas' | 'residence', code: string) =>
    onChange({
      ...value,
      none: false,
      [key]: value[key].includes(code)
        ? value[key].filter((c) => c !== code)
        : [...value[key], code],
    });
  const group = (key: 'visas' | 'residence', codes: readonly string[], title: string) => (
    <View style={{ gap: 6 }}>
      <Text style={[textStyle.subhead, { color: semantic.label, fontWeight: '600' }]}>{title}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {codes.map((c) => (
          <Chip
            key={c}
            label={names[c] ?? c}
            selected={value[key].includes(c)}
            onPress={() => toggle(key, c)}
          />
        ))}
      </View>
    </View>
  );
  return (
    <View style={{ gap: 10 }}>
      {group('visas', VISA_CODES, t.transit.held.visas)}
      {group('residence', RESIDENCE_CODES, t.transit.held.residence)}
      <View style={{ flexDirection: 'row' }}>
        <Chip
          label={t.transit.held.none}
          selected={value.none}
          onPress={() => onChange({ visas: [], residence: [], none: !value.none })}
        />
      </View>
    </View>
  );
}
