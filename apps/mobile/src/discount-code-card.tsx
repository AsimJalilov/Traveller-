import * as Clipboard from 'expo-clipboard';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import { Text } from './themed-text';
import { ApiError } from './api-core';
import { DISCOUNT_REASONS, type DiscountCode, type DiscountReason } from './discount-codes-api';
import { useI18n } from './i18n';
import { format, formatDate, plural } from './i18n-core';
import { useSession } from './session';
import { colors } from './theme';
import { Button, Card, Chip, Notice, styles } from './ui';

/** Error code from the API → the section's message key. */
export function discountErrorKey(e: unknown): string {
  if (!(e instanceof ApiError)) return 'actionError';
  const map: Record<string, string> = {
    network: 'actionError',
    rate_limited: 'rateLimited',
    already_claimed: 'alreadyClaimed',
    claim_limit: 'claimLimit',
    suspended: 'suspended',
    not_found: 'gone',
    not_revealed: 'notRevealed',
    own_code: 'ownCode',
    phone_required: 'phoneRequired',
    terms_required: 'termsRequired',
    duplicate: 'duplicate',
    active_limit: 'activeLimit',
    locked_after_reveal: 'lockedAfterReveal',
  };
  return map[e.code] ?? e.code;
}

const DAY = 86_400_000;
const todayIso = () => {
  // Asia/Baku is UTC+4 all year.
  return new Date(Date.now() + 4 * 3_600_000).toISOString().slice(0, 10);
};

export function DiscountCodeCard({
  code: initial,
  detail = false,
  onGone,
}: {
  code: DiscountCode;
  detail?: boolean;
  onGone?: (id: string) => void;
}) {
  const { t, locale } = useI18n();
  const tc = t.discountCodes;
  const session = useSession();
  const router = useRouter();
  const [c, setC] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [lost, setLost] = useState(false);
  const [saved, setSaved] = useState<string | null>(null);
  const [reportOpen, setReportOpen] = useState(false);
  const [reason, setReason] = useState<DiscountReason | null>(null);
  const [details, setDetails] = useState('');
  const [waitUntil, setWaitUntil] = useState(0);
  const errText = (k: string) => (tc.errors as Record<string, string>)[k] ?? tc.errors.actionError;

  const left = Math.round(
    (Date.parse(`${c.validUntil}T00:00:00Z`) - Date.parse(`${todayIso()}T00:00:00Z`)) / DAY,
  );
  const pct = format(tc.percentValue, { n: c.percent });

  const fail = (e: unknown) => {
    const k = discountErrorKey(e);
    if (k === 'alreadyClaimed') {
      setLost(true);
      setTimeout(() => onGone?.(c.id), 4000);
      return;
    }
    if (k === 'rateLimited') setWaitUntil(Date.now() + 60_000);
    setError(errText(k));
  };

  const reveal = async () => {
    if (!session.me) {
      router.push('/sign-in');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const r =
        c.kind === 'single_use'
          ? await session.discountCodes.claim(c.id)
          : await session.discountCodes.reveal(c.id);
      setC((x) => ({
        ...x,
        code: r.code,
        revealed: true,
        claimedByViewer: x.kind === 'single_use',
      }));
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  };

  const copy = async () => {
    if (!c.code) return;
    try {
      await Clipboard.setStringAsync(c.code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError(tc.copyFailed);
    }
  };

  const give = async (result: 'worked' | 'failed') => {
    if (c.feedback === result) return;
    setError(null);
    try {
      await session.discountCodes.feedback(c.id, result);
      setC((x) => ({
        ...x,
        feedback: result,
        worked: x.worked + (result === 'worked' ? 1 : 0) - (x.feedback === 'worked' ? 1 : 0),
        failed: x.failed + (result === 'failed' ? 1 : 0) - (x.feedback === 'failed' ? 1 : 0),
      }));
      setSaved(tc.feedback.saved);
    } catch (e) {
      fail(e);
    }
  };

  const sendReport = async () => {
    if (!reason) {
      setError(tc.errors.reasonRequired);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await session.discountCodes.report(c.id, reason, details);
      setC((x) => ({ ...x, reported: true }));
      setReportOpen(false);
      setSaved(tc.report.sent);
    } catch (e) {
      if (e instanceof ApiError && e.errors?.details) {
        setError(errText(e.errors.details));
      } else fail(e);
    } finally {
      setBusy(false);
    }
  };

  const canFeedback = !c.isOwner && !!c.code && (c.kind === 'public' || c.claimedByViewer);
  const waiting = waitUntil > Date.now();
  const kindLabel = c.kind === 'public' ? tc.kind.public : tc.kind.single_use;

  return (
    <Card style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
        <Text style={{ color: colors.muted, fontSize: 13, fontWeight: '600' }}>
          {tc.categories[c.category].toUpperCase()}
        </Text>
        <Text
          style={{
            color: c.kind === 'public' ? colors.muted : colors.warnText,
            fontSize: 13,
            fontWeight: '600',
          }}
        >
          {kindLabel}
        </Text>
      </View>
      <Pressable
        accessibilityRole={detail ? 'header' : 'link'}
        disabled={detail}
        onPress={() => router.push({ pathname: '/discount-codes/[id]', params: { id: c.id } })}
      >
        <Text style={{ fontSize: detail ? 24 : 20, fontWeight: '700', color: colors.text }}>
          {c.brand}
        </Text>
      </Pressable>
      {c.isOwner ? (
        <Text style={{ color: colors.brand, fontWeight: '600' }}>{tc.yours}</Text>
      ) : null}
      {c.claimedByViewer ? (
        <Text style={{ color: colors.warnText, fontWeight: '600' }}>{tc.claimedByYou}</Text>
      ) : null}

      <Text style={styles.label}>{tc.card.code}</Text>
      {c.code ? (
        <Text
          selectable
          accessibilityLabel={format(tc.codeA11y, { spaced: c.code.split('').join(' ') })}
          style={{ fontFamily: 'Courier', fontSize: 20, letterSpacing: 3, color: colors.text }}
        >
          {c.code}
        </Text>
      ) : (
        <Text
          accessibilityLabel={tc.maskedA11y}
          style={{ fontSize: 20, letterSpacing: 3, color: colors.muted }}
        >
          {'••••••'}
        </Text>
      )}
      {lost ? (
        <Notice text={`${tc.claimedLabel}. ${tc.errors.alreadyClaimed}`} />
      ) : c.isOwner ? null : c.code ? (
        <Button label={copied ? tc.copied : tc.copy} kind="secondary" onPress={() => void copy()} />
      ) : (
        <Button
          label={
            !session.me
              ? t.mobile.discountCodes.signInToReveal
              : waiting
                ? tc.errors.waitMinute
                : c.kind === 'single_use'
                  ? tc.claim
                  : tc.reveal
          }
          busy={busy}
          disabled={waiting}
          onPress={() => void reveal()}
        />
      )}
      {!c.code && !lost && c.kind === 'single_use' && !c.isOwner ? (
        <Text style={styles.muted}>{tc.claimHint}</Text>
      ) : null}

      <Text style={styles.label}>{tc.card.expiry}</Text>
      <Text style={{ color: colors.text }}>
        {formatDate(locale, c.validUntil)}
        {left >= 0 && left <= 7
          ? ` · ${left === 0 ? tc.endsToday : plural(locale, tc.daysLeft, left)}`
          : ''}
      </Text>
      <Text style={styles.label}>{tc.card.percent}</Text>
      <Text
        accessibilityLabel={format(tc.percentA11y, { n: c.percent })}
        style={{ fontSize: 22, fontWeight: '700', color: colors.brand }}
      >
        {pct}
      </Text>
      <Text style={styles.label}>{tc.card.conditions}</Text>
      <Text
        selectable
        style={{ color: colors.text, lineHeight: 20 }}
        numberOfLines={detail ? undefined : 4}
      >
        {c.conditions}
      </Text>

      {canFeedback ? (
        <View style={{ gap: 8 }}>
          <Text style={styles.label}>{tc.feedback.question}</Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Chip
              label={tc.feedback.worked}
              selected={c.feedback === 'worked'}
              onPress={() => void give('worked')}
            />
            <Chip
              label={tc.feedback.failed}
              selected={c.feedback === 'failed'}
              onPress={() => void give('failed')}
            />
          </View>
        </View>
      ) : null}

      {c.stale ? <Notice text={tc.stale} /> : null}
      <Text style={styles.muted}>
        {c.worked || c.failed
          ? format(tc.feedback.summary, { worked: c.worked, failed: c.failed })
          : tc.feedback.none}
      </Text>
      <Text style={[styles.muted, { fontSize: 13 }]}>
        {plural(locale, tc.posterLine, c.posterWorked)}
      </Text>
      {error ? <Notice text={error} tone="error" /> : null}
      {saved ? (
        <Text accessibilityLiveRegion="polite" style={{ color: colors.success }}>
          {saved}
        </Text>
      ) : null}

      {!c.isOwner && session.me ? (
        c.reported ? (
          <Text style={styles.muted}>{tc.report.done}</Text>
        ) : reportOpen ? (
          <View style={{ gap: 8 }}>
            <Text style={styles.label}>{tc.report.reasonLegend}</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {DISCOUNT_REASONS.map((r) => (
                <Chip
                  key={r}
                  radio
                  label={tc.report.reasons[r]}
                  selected={reason === r}
                  onPress={() => setReason(r)}
                />
              ))}
            </View>
            <Text style={styles.label}>{tc.report.details}</Text>
            <TextInput
              value={details}
              onChangeText={setDetails}
              maxLength={500}
              multiline
              accessibilityLabel={tc.report.details}
              style={[styles.input, { minHeight: 80, paddingTop: 10 }]}
            />
            <Button label={tc.report.submit} busy={busy} onPress={() => void sendReport()} />
            <Button label={tc.dismiss} kind="secondary" onPress={() => setReportOpen(false)} />
          </View>
        ) : (
          <Pressable
            accessibilityRole="button"
            onPress={() => setReportOpen(true)}
            style={{ minHeight: 44, justifyContent: 'center' }}
          >
            <Text style={{ color: colors.muted, fontWeight: '600' }}>{tc.report.open}</Text>
          </Pressable>
        )
      ) : null}
    </Card>
  );
}
