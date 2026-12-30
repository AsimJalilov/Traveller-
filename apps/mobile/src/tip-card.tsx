import { Pressable, View } from 'react-native';
import { Text } from './themed-text';
import { useI18n } from './i18n';
import { format, plural } from './i18n-core';
import type { Tip } from './tips-api';
import { highlightParts } from './tips-core';
import { colors } from './theme';
import { Card, VisaBadge, styles } from './ui';

/** Plain text with search matches in bold on a brand-soft background. */
export function Marked({
  text,
  ranges,
  style,
}: {
  text: string;
  ranges: [number, number][];
  style?: object;
}) {
  return (
    <Text style={style}>
      {highlightParts(text, ranges).map((p, i) =>
        p.mark ? (
          <Text key={i} style={{ fontWeight: '700', backgroundColor: colors.brandSoft }}>
            {p.text}
          </Text>
        ) : (
          p.text
        ),
      )}
    </Text>
  );
}

/** A tip in a list: the whole card opens the tip. */
export function TipCard({
  tip,
  onPress,
  compact = false,
}: {
  tip: Tip;
  onPress: () => void;
  compact?: boolean;
}) {
  const { t, locale } = useI18n();
  const tt = t.tips;
  const meta = [
    tip.city,
    format(tt.card.visit, { month: tip.visitLabel }),
    format(tt.card.readingTime, { minutes: tip.readingMinutes }),
  ].filter(Boolean);
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={tip.title}
      onPress={onPress}
      style={({ pressed }) => [pressed && { opacity: 0.85 }]}
    >
      <Card style={{ gap: 8 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
          <Text style={{ color: colors.muted, fontWeight: '600', fontSize: 13 }}>
            {tt.categories[tip.category]}
          </Text>
          {tip.language !== locale ? (
            <Text
              accessibilityLabel={format(tt.card.languageLabel, {
                language: tt.languages[tip.language],
              })}
              style={{ color: colors.muted, fontWeight: '700', fontSize: 12 }}
            >
              {tip.language.toUpperCase()}
            </Text>
          ) : null}
        </View>
        <Marked
          text={tip.title}
          ranges={tip.highlights.title}
          style={{ fontSize: 17, fontWeight: '700', color: colors.text }}
        />
        <Text style={[styles.muted, { fontSize: 13 }]}>{meta.join(' · ')}</Text>
        {tip.old ? (
          <Text style={{ color: colors.warnText, fontSize: 13, fontWeight: '600' }}>
            {tt.oldVisit}
          </Text>
        ) : null}
        <Marked
          text={tip.excerpt}
          ranges={tip.highlights.excerpt}
          style={{ color: colors.text, lineHeight: 21 }}
        />
        {tip.mentionsVisa && !compact ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            {tip.visa ? <VisaBadge type={tip.visa.type} /> : null}
            <Text style={[styles.muted, { fontSize: 12 }]}>{tt.card.visaCardNote}</Text>
          </View>
        ) : null}
        <View
          style={{
            flexDirection: 'row',
            justifyContent: 'space-between',
            gap: 8,
            flexWrap: 'wrap',
          }}
        >
          <Text style={{ color: colors.text, fontWeight: '600', fontSize: 13 }}>
            {tip.author.displayName}
            {tip.author.phoneVerified ? (
              <Text style={{ color: colors.success, fontWeight: '400' }}>
                {` · ✓ ${tt.card.phoneVerified}`}
              </Text>
            ) : null}
          </Text>
          <Text style={{ color: colors.brand, fontWeight: '700', fontSize: 13 }}>
            {plural(locale, tt.card.helpfulCount, tip.helpfulCount)}
          </Text>
        </View>
      </Card>
    </Pressable>
  );
}
