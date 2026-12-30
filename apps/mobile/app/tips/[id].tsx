import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Alert, Modal, Pressable, ScrollView, TextInput, View } from 'react-native';
import { Text } from '@/themed-text';
import { ApiError } from '@/api-core';
import { useI18n } from '@/i18n';
import { countryName, format, plural } from '@/i18n-core';
import { useSession } from '@/session';
import { colors, themed } from '@/theme';
import { Marked, TipCard } from '@/tip-card';
import type { Tip, TipDetail } from '@/tips-api';
import { TIP_REPORT_REASONS, tipCodeText, tipStatusText, type TipReportReason } from '@/tips-core';
import { Button, Card, Chip, ErrorState, Loading, Notice, VisaBadge, styles } from '@/ui';

const h2 = themed(() => ({ fontSize: 18, fontWeight: '700' as const, color: colors.text }));

export default function TipScreen() {
  const { t, locale } = useI18n();
  const tt = t.tips;
  const session = useSession();
  const router = useRouter();
  const { id, q } = useLocalSearchParams<{ id: string; q?: string }>();
  const [tip, setTip] = useState<TipDetail | null>(null);
  const [related, setRelated] = useState<Tip[]>([]);
  const [error, setError] = useState<'gone' | 'load' | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [sheet, setSheet] = useState(false);
  const [reason, setReason] = useState<TipReportReason | null>(null);
  const [details, setDetails] = useState('');
  const [sent, setSent] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      const r = await session.tips.get(id, q);
      setTip(r.tip);
      const rel = await session.tips
        .list({ country: r.tip.countryCode, sort: 'helpful', locale })
        .catch(() => null);
      setRelated((rel?.items ?? []).filter((x) => x.id !== r.tip.id).slice(0, 3));
    } catch (e) {
      setError(e instanceof ApiError && e.status === 404 ? 'gone' : 'load');
    }
  }, [session.tips, id, q, locale]);

  useEffect(() => {
    void load();
  }, [load]);

  if (error === 'gone')
    return (
      <View style={{ padding: 16 }}>
        <Notice text={tt.errors.gone} />
      </View>
    );
  if (error) return <ErrorState message={tt.errors.loadError} onRetry={() => void load()} />;
  if (!tip) return <Loading />;

  const vote = async () => {
    if (!session.me) return router.push('/sign-in');
    setBusy(true);
    setMsg(null);
    try {
      const r = await session.tips.vote(tip.id, !tip.viewerVoted);
      setTip({ ...tip, helpfulCount: r.helpfulCount, viewerVoted: r.voted });
    } catch (e) {
      setMsg(tipCodeText(tt, e instanceof ApiError ? e.code : 'network'));
    } finally {
      setBusy(false);
    }
  };
  const report = async () => {
    if (!reason) return setMsg(tt.errors.reasonRequired);
    setBusy(true);
    setMsg(null);
    try {
      await session.tips.report(tip.id, reason, details);
      setTip({ ...tip, viewerReported: true });
      setSent(true);
      setSheet(false);
    } catch (e) {
      const code = e instanceof ApiError ? e.code : 'network';
      if (code === 'already_reported') setTip({ ...tip, viewerReported: true });
      setMsg(tipCodeText(tt, code));
    } finally {
      setBusy(false);
    }
  };
  const remove = () =>
    Alert.alert(tt.delete, tt.deleteConfirm, [
      { text: tt.cancel, style: 'cancel' },
      {
        text: tt.delete,
        style: 'destructive',
        onPress: async () => {
          try {
            await session.tips.remove(tip.id);
            router.replace('/tips/mine');
          } catch (e) {
            setMsg(tipCodeText(tt, e instanceof ApiError ? e.code : 'network'));
          }
        },
      },
    ]);
  const hidden = tip.status === 'hidden';
  const meta = [
    tip.city,
    format(tt.card.visit, { month: tip.visitLabel }),
    format(tt.card.readingTime, { minutes: tip.readingMinutes }),
    tip.edited ? tt.edited : null,
  ].filter(Boolean);

  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 14 }}>
      {hidden ? (
        <Notice text={`${tt.status.hidden}: ${tipStatusText(tt, tip.statusReason)}`} tone="error" />
      ) : null}
      <Text style={{ color: colors.muted, fontWeight: '600' }}>
        {`${countryName(locale, tip.countryCode)} · ${tt.categories[tip.category]}`}
      </Text>
      <Marked
        text={tip.title}
        ranges={tip.highlights.title}
        style={[styles.h1, { lineHeight: 32 }]}
      />
      <Text style={styles.muted}>{meta.join(' · ')}</Text>
      {tip.old ? (
        <Text style={{ color: colors.warnText, fontWeight: '600' }}>{tt.oldVisit}</Text>
      ) : null}
      <Text style={{ color: colors.text }}>
        <Text style={{ fontWeight: '700' }}>{tip.author.displayName}</Text>
        {tip.author.phoneVerified ? ` · ✓ ${tt.card.phoneVerified}` : ''}
        {` · ${format(tt.card.authorStats, { tips: tip.author.tipCount, helpful: tip.author.helpfulTotal })}`}
      </Text>
      {tip.mentionsVisa ? (
        <Card style={{ gap: 8, backgroundColor: colors.warnBg }}>
          <Text style={{ color: colors.warnText, lineHeight: 20 }}>{tt.visaDisclaimer}</Text>
          {tip.visa ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <VisaBadge type={tip.visa.type} />
              {tip.visa.maxStayDays ? (
                <Text style={{ color: colors.text }}>
                  {format(tt.visaMaxStay, { days: tip.visa.maxStayDays })}
                </Text>
              ) : null}
            </View>
          ) : (
            <Text style={{ color: colors.text }}>{tt.visaNoRule}</Text>
          )}
          <Button
            label={tt.visaLink}
            kind="secondary"
            onPress={() =>
              router.push({ pathname: '/country/[slug]', params: { slug: tip.countrySlug } })
            }
          />
        </Card>
      ) : null}
      <Marked
        text={tip.body}
        ranges={tip.bodyHighlights ?? []}
        style={{ color: colors.text, fontSize: 17, lineHeight: 27 }}
      />
      {msg ? <Notice text={msg} tone="error" /> : null}
      {sent ? <Notice text={tt.reportSent} /> : null}
      {!hidden && !tip.isOwner ? (
        <View style={{ gap: 10 }}>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ selected: tip.viewerVoted, busy }}
            accessibilityLabel={format(tt.voteA11y, { count: tip.helpfulCount })}
            disabled={busy}
            onPress={() => void vote()}
            style={{
              minHeight: 48,
              borderRadius: 14,
              alignItems: 'center',
              justifyContent: 'center',
              borderWidth: 1,
              borderColor: colors.brand,
              backgroundColor: tip.viewerVoted ? colors.brandSoft : colors.card,
            }}
          >
            <Text style={{ color: colors.brand, fontWeight: '700', fontSize: 16 }}>
              {`👍 ${format(tip.viewerVoted ? tt.voted : tt.vote, { count: tip.helpfulCount })}`}
            </Text>
          </Pressable>
          <Button
            label={tip.viewerReported ? tt.reported : tt.report}
            kind="secondary"
            disabled={tip.viewerReported}
            onPress={() => (session.me ? setSheet(true) : router.push('/sign-in'))}
          />
        </View>
      ) : null}
      {tip.isOwner ? (
        <View style={{ gap: 10 }}>
          <Text style={styles.muted}>{plural(locale, tt.card.helpfulCount, tip.helpfulCount)}</Text>
          {!hidden ? (
            <Button
              label={tt.edit}
              kind="secondary"
              onPress={() => router.push({ pathname: '/tips/new', params: { id: tip.id } })}
            />
          ) : null}
          <Button label={tt.delete} kind="danger" onPress={remove} />
        </View>
      ) : null}
      <Notice text={tt.disclaimer} />
      {related.length ? (
        <View style={{ gap: 10 }}>
          <Text style={h2} accessibilityRole="header">
            {tt.related}
          </Text>
          {related.map((r) => (
            <TipCard
              key={r.id}
              tip={r}
              compact
              onPress={() => router.push({ pathname: '/tips/[id]', params: { id: r.id } })}
            />
          ))}
        </View>
      ) : null}
      <Modal
        visible={sheet}
        transparent
        animationType="slide"
        onRequestClose={() => setSheet(false)}
      >
        <View
          style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(15,23,42,0.4)' }}
        >
          <ScrollView
            style={{
              maxHeight: '85%',
              backgroundColor: colors.card,
              borderTopLeftRadius: 20,
              borderTopRightRadius: 20,
            }}
            contentContainerStyle={{ padding: 16, gap: 10 }}
          >
            <Text style={h2} accessibilityRole="header">
              {tt.reportTitle}
            </Text>
            {TIP_REPORT_REASONS.map((r) => (
              <Chip
                radio
                key={r}
                label={tt.reportReasons[r]}
                selected={reason === r}
                onPress={() => setReason(r)}
              />
            ))}
            <Text style={styles.label}>{tt.reportDetails}</Text>
            <Text style={[styles.muted, { fontSize: 13 }]}>{tt.reportDetailsHint}</Text>
            <TextInput
              value={details}
              onChangeText={setDetails}
              multiline
              maxLength={500}
              accessibilityLabel={tt.reportDetails}
              style={[styles.input, { minHeight: 80, paddingTop: 10 }]}
            />
            {msg ? <Notice text={msg} tone="error" /> : null}
            <Button label={tt.reportSubmit} busy={busy} onPress={() => void report()} />
            <Button label={tt.cancel} kind="secondary" onPress={() => setSheet(false)} />
          </ScrollView>
        </View>
      </Modal>
    </ScrollView>
  );
}
