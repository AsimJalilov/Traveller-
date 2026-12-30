import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Alert as NativeAlert, ScrollView, TextInput, View } from 'react-native';
import { Text } from '@/themed-text';
import { ApiError, errorMessageKey, type PlanDetail } from '@/api-core';
import { ContactCard, PlanSummary, ratingLabel } from '@/buddy-ui';
import { RatingForm } from '@/rating-form';
import { useI18n } from '@/i18n';
import { formatDate } from '@/i18n-core';
import { ExpensesEntry } from '@/ledger-screen';
import { useSession } from '@/session';
import { colors } from '@/theme';
import { Button, Card, ErrorState, Loading, Notice, SignInPrompt, styles } from '@/ui';

export default function PlanScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, locale } = useI18n();
  const session = useSession();
  const router = useRouter();
  const d = t.buddy.detail;
  const errs = t.buddy.errors;
  const [plan, setPlan] = useState<PlanDetail | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      setPlan(await session.more.plan(id));
    } catch (e) {
      setLoadError(
        e instanceof ApiError && e.status === 404
          ? errs.join.notFound
          : t.mobile.common[errorMessageKey(e) ?? 'networkError'],
      );
    }
  }, [errs.join.notFound, id, session.more, t]);

  useEffect(() => {
    if (session.me) void load();
  }, [load, session.me]);

  /** Runs an action, then reloads the plan; maps server codes to messages. */
  const act = async (run: () => Promise<unknown>) => {
    setBusy(true);
    setActionError(null);
    try {
      await run();
      await load();
      return true;
    } catch (e) {
      const joinCodes = errs.join as Record<string, string>;
      if (e instanceof ApiError && e.errors?.message) setActionError(errs.message);
      else if (e instanceof ApiError && e.code === 'limit') setActionError(errs.join.limit);
      else if (e instanceof ApiError && e.code && joinCodes[e.code])
        setActionError(joinCodes[e.code] ?? null);
      else setActionError(t.mobile.common[errorMessageKey(e) ?? 'networkError'] ?? errs.generic);
      return false;
    } finally {
      setBusy(false);
    }
  };

  const confirm = (title: string, label: string, run: () => Promise<unknown>) =>
    NativeAlert.alert(title, '', [
      { text: t.mobile.common.cancel, style: 'cancel' },
      { text: label, style: 'destructive', onPress: () => void act(run) },
    ]);

  const openChat = (requestId: string) =>
    router.push({ pathname: '/buddy/chat/[id]', params: { id: requestId } });
  const openMember = (memberId: string) =>
    router.push({ pathname: '/buddy/members/[id]', params: { id: memberId } });

  if (!session.me) return <SignInPrompt />;
  if (loadError) return <ErrorState message={loadError} onRetry={() => void load()} />;
  if (!plan) return <Loading />;

  return (
    <ScrollView
      contentContainerStyle={{ padding: 16, gap: 12 }}
      keyboardShouldPersistTaps="handled"
    >
      <PlanSummary plan={plan} />
      {plan.hidden ? <Notice text={d.hidden} /> : null}
      <Card style={{ gap: 6 }}>
        <Text style={styles.label}>{`${d.owner} · ${d.status[plan.status]}`}</Text>
        <Text style={{ color: colors.text, lineHeight: 21 }}>{plan.description}</Text>
        {ratingLabel(locale, t.buddy.rating.summary, plan.owner.rating) ? (
          <Text style={{ color: colors.text, fontWeight: '600' }}>
            {ratingLabel(locale, t.buddy.rating.summary, plan.owner.rating)}
          </Text>
        ) : null}
        {!plan.isOwner ? (
          <Text
            accessibilityRole="link"
            style={{ color: colors.brand, fontWeight: '600' }}
            onPress={() => openMember(plan.owner.id)}
          >
            {t.mobile.buddy.profile}
          </Text>
        ) : null}
      </Card>
      {actionError ? <Notice text={actionError} tone="error" /> : null}

      {plan.ownerContact ? <ContactCard contact={plan.ownerContact} /> : null}

      {!plan.isOwner && plan.myRequest ? (
        <Card style={{ gap: 8 }}>
          <Text style={styles.label}>{d.yourRequest}</Text>
          <Text
            style={{
              color: plan.myRequest.status === 'accepted' ? colors.brand : colors.text,
              fontWeight: '700',
            }}
          >
            {plan.myRequest.status === 'accepted'
              ? t.mobile.buddy.joined
              : d.requestStatus[plan.myRequest.status]}
          </Text>
          <Text style={styles.muted}>{plan.myRequest.message}</Text>
          {plan.myRequest.status === 'accepted' || plan.myRequest.status === 'cancelled' ? (
            <Button label={t.buddy.chat.open} onPress={() => openChat(plan.myRequest?.id ?? '')} />
          ) : null}
          {plan.myRequest.status === 'pending' || plan.myRequest.status === 'accepted' ? (
            <Button
              label={d.cancel}
              kind="secondary"
              busy={busy}
              onPress={() =>
                confirm(d.cancelConfirm, d.cancel, () =>
                  session.more.cancelRequest(plan.myRequest?.id ?? ''),
                )
              }
            />
          ) : null}
        </Card>
      ) : null}

      {/* Shared expenses (shown only to the owner and accepted members by the server) */}
      {plan.isOwner || plan.myRequest?.status === 'accepted' ? (
        <ExpensesEntry subject={{ kind: 'plan', id: plan.id }} />
      ) : null}

      {!plan.isOwner && !plan.myRequest && plan.joinVerdict === 'ok' ? (
        <Card style={{ gap: 8 }}>
          <Text style={styles.label}>{d.requestTitle}</Text>
          {sent ? (
            <Text style={{ color: colors.brand, fontWeight: '600' }}>
              {t.mobile.buddy.requestSent}
            </Text>
          ) : (
            <>
              <TextInput
                value={message}
                onChangeText={setMessage}
                multiline
                maxLength={500}
                style={[styles.input, { minHeight: 96, textAlignVertical: 'top' }]}
                accessibilityLabel={d.message}
                placeholder={d.message}
              />
              <Text style={[styles.muted, { fontSize: 13 }]}>{d.messageHint}</Text>
              <Button
                label={d.send}
                busy={busy}
                onPress={() =>
                  void act(() => session.more.join(plan.id, message.trim())).then((ok) => {
                    if (ok) {
                      setSent(true);
                      setMessage('');
                    }
                  })
                }
              />
            </>
          )}
        </Card>
      ) : null}
      {!plan.isOwner &&
      !plan.myRequest &&
      plan.joinVerdict !== 'ok' &&
      plan.joinVerdict !== 'own' ? (
        <Notice text={errs.join[plan.joinVerdict]} />
      ) : null}

      {plan.isOwner ? (
        <>
          <Text style={[styles.label, { marginTop: 6 }]} accessibilityRole="header">
            {d.requests}
          </Text>
          {plan.requests.length === 0 ? <Text style={styles.muted}>{d.noRequests}</Text> : null}
          {plan.requests.map((r) => (
            <Card key={r.id} style={{ gap: 8 }}>
              <Text
                accessibilityRole="link"
                onPress={() => openMember(r.requester.id)}
                style={{ fontWeight: '600', color: colors.brand }}
              >
                {`${r.requester.displayName ?? '—'} · ${formatDate(locale, r.createdAt)}`}
              </Text>
              {ratingLabel(locale, t.buddy.rating.summary, r.requester.rating) ? (
                <Text style={styles.muted}>
                  {ratingLabel(locale, t.buddy.rating.summary, r.requester.rating)}
                </Text>
              ) : null}
              <Text style={{ color: colors.text }}>{r.message}</Text>
              <Text
                style={{
                  color: r.status === 'accepted' ? colors.brand : colors.muted,
                  fontWeight: '600',
                }}
              >
                {d.requestStatus[r.status]}
              </Text>
              {r.status === 'pending' && plan.status === 'open' ? (
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <View style={{ flex: 1 }}>
                    <Button
                      label={d.accept}
                      busy={busy}
                      onPress={() => void act(() => session.more.decide(r.id, true))}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Button
                      label={d.decline}
                      kind="secondary"
                      busy={busy}
                      onPress={() => void act(() => session.more.decide(r.id, false))}
                    />
                  </View>
                </View>
              ) : null}
              {r.contact ? <ContactCard contact={r.contact} /> : null}
              {r.status === 'accepted' || r.status === 'cancelled' ? (
                <Button label={t.buddy.chat.open} kind="secondary" onPress={() => openChat(r.id)} />
              ) : null}
            </Card>
          ))}
          {plan.status === 'open' || plan.status === 'full' ? (
            <Button
              label={d.close}
              kind="secondary"
              busy={busy}
              onPress={() =>
                confirm(d.closeConfirm, d.close, () => session.more.closePlan(plan.id))
              }
            />
          ) : null}
        </>
      ) : null}
      {plan.rateable.map((m) => (
        <RatingForm
          key={m.id}
          name={m.displayName ?? '—'}
          onSubmit={(stars, comment) => session.more.rate(plan.id, m.id, stars, comment)}
          onDone={() => void load()}
        />
      ))}
      <Text style={[styles.muted, { fontSize: 13 }]}>{t.buddy.plans.safety}</Text>
    </ScrollView>
  );
}
