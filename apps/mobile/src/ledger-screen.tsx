import Ionicons from '@expo/vector-icons/Ionicons';
import { Stack, useRouter } from 'expo-router';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import {
  Alert as NativeAlert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  Share,
  TextInput,
  View,
} from 'react-native';
import { Text } from './themed-text';
import { ApiError, errorMessageKey } from './api-core';
import { DateField } from './date-field';
import {
  EXPENSE_CATEGORIES,
  EXPENSE_CURRENCIES,
  INVITE_TTL_DAYS,
  amountToCents,
  centsToLocal,
  type ExpenseBody,
  type Ledger,
  type LedgerExpense,
  type LedgerPending,
} from './expenses-api';
import { useI18n } from './i18n';
import { format, plural } from './i18n-core';
import { useSession } from './session';
import { colors, radius, semantic } from './theme';
import { AppIcon } from './app-icon';
import {
  Button,
  Card,
  Chip,
  ErrorState,
  ListRow,
  Loading,
  Notice,
  SignInPrompt,
  Stepper,
  Toggle,
  styles,
  ListSection,
} from './ui';

type Subject = { kind: 'trip' | 'plan'; id: string };

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card style={{ gap: 10 }}>
      <Text
        accessibilityRole="header"
        style={{ fontSize: 17, fontWeight: '700', color: colors.text }}
      >
        {title}
      </Text>
      {children}
    </Card>
  );
}

function Sheet({
  visible,
  title,
  closeLabel,
  onClose,
  children,
}: {
  visible: boolean;
  title: string;
  closeLabel: string;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(15,23,42,0.4)' }}
      >
        <View
          accessibilityViewIsModal
          style={{
            maxHeight: '92%',
            backgroundColor: colors.card,
            borderTopLeftRadius: radius + 8,
            borderTopRightRadius: radius + 8,
          }}
        >
          <View
            style={{ flexDirection: 'row', alignItems: 'center', padding: 16, paddingBottom: 4 }}
          >
            <Text
              accessibilityRole="header"
              style={{ flex: 1, fontSize: 18, fontWeight: '700', color: colors.text }}
            >
              {title}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={closeLabel}
              onPress={onClose}
              style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
            >
              <Ionicons name="close" size={22} color={colors.muted} />
            </Pressable>
          </View>
          <ScrollView
            contentContainerStyle={{ padding: 16, paddingTop: 4, gap: 12, paddingBottom: 40 }}
          >
            {children}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const dirColor = (d: string) =>
  d === 'owes' ? colors.danger : d === 'owed' ? colors.success : colors.text;

/** Shared "Xərclər" screen for a trip or a buddy plan. */
export function LedgerScreen({ subject }: { subject: Subject }) {
  const { kind, id } = subject;
  const { t } = useI18n();
  const e = t.expenses;
  const session = useSession();
  const router = useRouter();
  const [ledger, setLedger] = useState<Ledger | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'start' | 'join' | 'notFound' | 'error'>(
    'loading',
  );
  const [joinId, setJoinId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState<{ expense?: LedgerExpense } | null>(null);
  const [detail, setDetail] = useState<LedgerExpense | null>(null);
  const [invite, setInvite] = useState<{ id: string; name: string } | 'general' | null>(null);
  const [startCurrency, setStartCurrency] = useState('AZN');
  const [startName, setStartName] = useState(session.me?.displayName ?? '');
  const [newName, setNewName] = useState('');
  const [joinName, setJoinName] = useState('');

  const message = useCallback(
    (err: unknown) => {
      const k = errorMessageKey(err);
      if (k) return t.mobile.common[k];
      if (err instanceof ApiError) {
        if (err.code === 'expense_limit' && ledger)
          return format(e.limitExpenses, { n: ledger.usage.maxExpenses });
        if (err.code === 'participant_limit') return e.inviteFull;
        const first = err.errors ? Object.values(err.errors)[0] : undefined;
        const errs = e.errors as Record<string, string>;
        return errs[first ?? err.code] ?? e.errors.generic;
      }
      return e.errors.generic;
    },
    [e, ledger, t],
  );

  const load = useCallback(async () => {
    if (!session.me) return;
    try {
      const r = await session.expenses.forSubject({ kind, id });
      if (r.ledger) {
        setLedger(r.ledger);
        setState('ready');
      } else if (r.canStart) setState('start');
      else if (r.canJoin) {
        setJoinId(r.ledgerId ?? null);
        setState('join');
      } else setState('notFound');
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) setState('notFound');
      else {
        setError(message(err));
        setState('error');
      }
    }
  }, [session.me, session.expenses, kind, id]);

  useEffect(() => {
    void load();
  }, [load]);

  const act = async (fn: () => Promise<{ ledger: Ledger } | unknown>, ok?: () => void) => {
    setBusy(true);
    setError(null);
    try {
      const r = await fn();
      if (r && typeof r === 'object' && 'ledger' in r) setLedger((r as { ledger: Ledger }).ledger);
      ok?.();
    } catch (err) {
      setError(message(err));
    } finally {
      setBusy(false);
    }
  };

  if (!session.me) return <SignInPrompt />;
  if (state === 'loading') return <Loading />;
  if (state === 'error')
    return <ErrorState message={error ?? e.error} onRetry={() => void load()} />;
  if (state === 'notFound')
    return (
      <View style={{ padding: 16 }}>
        <Card style={{ gap: 8 }}>
          <Text style={{ fontWeight: '700', color: colors.text }}>{e.notFound}</Text>
          <Text style={styles.muted}>{e.notFoundText}</Text>
        </Card>
      </View>
    );

  if (state === 'start')
    return (
      <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }}>
        <Stack.Screen options={{ title: e.title }} />
        <Section title={e.start.title}>
          <Text style={styles.muted}>{e.card.startHint}</Text>
          <Text style={styles.label}>{e.join.yourName}</Text>
          <TextInput
            style={styles.input}
            value={startName}
            onChangeText={setStartName}
            maxLength={40}
            autoComplete="nickname"
            accessibilityLabel={e.join.yourName}
            accessibilityHint={e.start.nameHint}
          />
          <Text style={[styles.muted, { fontSize: 13 }]}>{e.start.nameHint}</Text>
          <Text style={styles.label}>{e.start.currency}</Text>
          <View
            style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}
            accessibilityRole="radiogroup"
          >
            {EXPENSE_CURRENCIES.map((c) => (
              <Chip
                key={c}
                label={c}
                radio
                selected={startCurrency === c}
                onPress={() => setStartCurrency(c)}
              />
            ))}
          </View>
          <Text style={styles.muted}>{e.start.currencyHint}</Text>
          {error && <Notice tone="error" text={error} />}
          <Button
            label={e.start.submit}
            busy={busy}
            disabled={!startName.trim()}
            onPress={() =>
              void act(
                () => session.expenses.start(subject, startCurrency, startName.trim()),
                () => setState('ready'),
              )
            }
          />
          <Text style={styles.muted}>{e.noMoney}</Text>
        </Section>
      </ScrollView>
    );

  if (state === 'join')
    return (
      <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }}>
        <Stack.Screen options={{ title: e.title }} />
        <Section title={e.join.buddyTitle}>
          <Text style={styles.muted}>{e.join.buddyText}</Text>
          <Text style={styles.muted}>
            {session.me.displayName
              ? format(e.join.privacy, { name: session.me.displayName })
              : e.join.privacyNoName}
          </Text>
          {!session.me.displayName && (
            <View>
              <Text style={styles.label}>{e.join.yourName}</Text>
              <TextInput
                style={styles.input}
                value={joinName}
                onChangeText={setJoinName}
                maxLength={40}
              />
            </View>
          )}
          {error && <Notice tone="error" text={error} />}
          <Button
            label={e.joinButton}
            busy={busy}
            disabled={!joinId}
            onPress={() =>
              joinId &&
              void act(
                () => session.expenses.joinPlan(joinId, joinName || undefined),
                () => setState('ready'),
              )
            }
          />
          <Button label={e.decline} kind="secondary" onPress={() => router.back()} />
        </Section>
      </ScrollView>
    );

  const l = ledger;
  if (!l) return <Loading />;
  const owner = l.role === 'owner';
  const w = l.writable;
  const pendingBlock = (p: LedgerPending) => (
    <View style={{ gap: 8 }}>
      <Text style={{ color: colors.warnText, fontWeight: '600' }}>
        {p.stale ? e.pendingStale : e.pending}
      </Text>
      {p.canDecide && (
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <View style={{ flex: 1 }}>
            <Button
              label={e.iReceived}
              busy={busy}
              onPress={() => void act(() => session.expenses.decide(l.id, p.id, 'confirm'))}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Button
              label={e.notReceived}
              kind="secondary"
              disabled={busy}
              onPress={() => void act(() => session.expenses.decide(l.id, p.id, 'decline'))}
            />
          </View>
        </View>
      )}
    </View>
  );

  return (
    <View style={{ flex: 1 }}>
      <Stack.Screen options={{ title: l.subject.title }} />
      <ScrollView
        contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 100 }}
        refreshControl={<RefreshControl refreshing={false} onRefresh={() => void load()} />}
      >
        <Text style={styles.muted}>{l.subject.dates}</Text>
        {kind === 'trip' ? (
          <ListSection>
            <ListRow
              title={t.dayPlan.row}
              subtitle={t.dayPlan.shared}
              icon={
                <AppIcon sf="calendar" ion="calendar-outline" size={20} color={semantic.tint} />
              }
              onPress={() => router.push({ pathname: '/trips/[id]/plan', params: { id } })}
            />
          </ListSection>
        ) : null}
        {l.locked ? <Notice text={e.locked} /> : l.readOnly ? <Notice text={e.readOnly} /> : null}
        {error && <Notice tone="error" text={error} />}

        <Card style={{ gap: 6 }}>
          <Text style={styles.muted}>{e.summary}</Text>
          <Text style={{ fontSize: 22, fontWeight: '800', color: dirColor(l.direction) }}>
            {l.summary}
          </Text>
          <Text style={styles.muted}>{l.total}</Text>
        </Card>

        <Section title={e.whoOwes}>
          {l.count === 0 ? (
            <View style={{ gap: 4 }}>
              <Text style={{ fontWeight: '600', color: colors.text }}>{e.empty}</Text>
              <Text style={styles.muted}>{e.emptyHint}</Text>
            </View>
          ) : l.allSettled ? (
            <Text style={{ color: colors.success, fontWeight: '600' }}>{e.allSettled}</Text>
          ) : (
            l.transfers.map((x) => (
              <View
                key={`${x.fromId}-${x.toId}`}
                style={{
                  gap: 8,
                  padding: 12,
                  borderRadius: 12,
                  backgroundColor: x.pending
                    ? colors.warnBg
                    : x.involvesMe
                      ? colors.brandSoft
                      : colors.bg,
                }}
              >
                <Text
                  accessibilityLabel={x.a11y}
                  style={{ fontWeight: '700', color: colors.text, fontSize: 16 }}
                >
                  {`${x.from} → ${x.to} · ${x.amount}`}
                </Text>
                {x.pending ? (
                  pendingBlock(x.pending)
                ) : x.action ? (
                  <Button
                    label={
                      x.action === 'iPaid'
                        ? e.iPaid
                        : x.action === 'iReceived'
                          ? e.iReceived
                          : e.markPaid
                    }
                    kind={x.action === 'iPaid' ? 'primary' : 'secondary'}
                    busy={busy}
                    onPress={() =>
                      void act(() =>
                        session.expenses.settle(l.id, {
                          fromId: x.fromId,
                          toId: x.toId,
                          amountCents: x.amountCents,
                        }),
                      )
                    }
                  />
                ) : null}
              </View>
            ))
          )}
          {l.pending.length > 0 && (
            <View style={{ gap: 8 }}>
              <Text style={styles.label}>{e.pendingTitle}</Text>
              {l.pending.map((p) => (
                <View key={p.id} style={[styles.notice, { gap: 8 }]}>
                  <Text style={{ fontWeight: '600', color: colors.text }}>{p.line}</Text>
                  {pendingBlock(p)}
                </View>
              ))}
            </View>
          )}
          <Text style={[styles.muted, { fontSize: 13 }]}>{e.noMoney}</Text>
        </Section>

        <Section title={e.balancesTitle}>
          {l.balances.map((b) => (
            <View
              key={b.participantId}
              style={{
                flexDirection: 'row',
                justifyContent: 'space-between',
                gap: 8,
                minHeight: 32,
              }}
            >
              <Text
                style={{
                  flex: 1,
                  color: b.deleted ? colors.muted : colors.text,
                  fontStyle: b.deleted ? 'italic' : 'normal',
                  fontWeight: b.isMe ? '700' : '500',
                }}
              >
                {b.isMe ? `${b.name} (${e.you})` : b.name}
              </Text>
              <Text style={{ color: dirColor(b.direction), fontWeight: '600' }}>
                {b.direction === 'settled' ? b.balance : `${b.balance} · ${b.word}`}
              </Text>
            </View>
          ))}
        </Section>

        <Section title={e.listTitle}>
          {l.expenses.length === 0 ? (
            <View style={{ gap: 4 }}>
              <Text style={{ fontWeight: '600', color: colors.text }}>{e.empty}</Text>
              <Text style={styles.muted}>{e.emptyHint}</Text>
            </View>
          ) : (
            l.expenses.map((x) => (
              <Pressable
                key={x.id}
                accessibilityRole="button"
                onPress={() => setDetail(x)}
                style={{ flexDirection: 'row', gap: 8, minHeight: 52, alignItems: 'center' }}
              >
                <View style={{ flex: 1 }}>
                  <Text numberOfLines={1} style={{ fontWeight: '600', color: colors.text }}>
                    {x.title}
                  </Text>
                  <Text style={[styles.muted, { fontSize: 13 }]}>
                    {`${x.categoryLabel} · ${format(e.paidByName, { name: x.payer })} · ${x.date}`}
                  </Text>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={{ fontWeight: '700', color: colors.text }}>{x.amount}</Text>
                  {x.converted && (
                    <Text style={[styles.muted, { fontSize: 12 }]}>{`≈ ${x.tripAmount}`}</Text>
                  )}
                </View>
              </Pressable>
            ))
          )}
        </Section>

        {l.history.length > 0 && (
          <Section title={e.historyTitle}>
            {l.history.map((h) => (
              <View key={h.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <View style={{ flex: 1 }}>
                  <Text
                    style={{ fontWeight: '600', color: colors.text }}
                  >{`${h.from} → ${h.to} · ${h.amount}`}</Text>
                  <Text style={styles.muted}>{`${h.statusLabel} · ${h.date}`}</Text>
                </View>
                {h.canUndo && (
                  <Chip
                    label={e.undo}
                    selected={false}
                    onPress={() =>
                      NativeAlert.alert(e.undo, e.undoConfirm, [
                        { text: e.form.cancel, style: 'cancel' },
                        {
                          text: e.undo,
                          onPress: () => void act(() => session.expenses.undo(l.id, h.id)),
                        },
                      ])
                    }
                  />
                )}
              </View>
            ))}
          </Section>
        )}

        <Section title={e.members.title}>
          <Text style={styles.muted}>{`${l.usage.participants} / ${l.usage.maxParticipants}`}</Text>
          {l.participants.map((p) => (
            <View
              key={p.id}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44 }}
            >
              <View style={{ flex: 1 }}>
                <Text
                  style={{
                    fontWeight: '600',
                    color: p.deleted ? colors.muted : colors.text,
                    fontStyle: p.deleted ? 'italic' : 'normal',
                  }}
                >
                  {p.isMe ? `${p.name} (${e.you})` : p.name}
                </Text>
                <Text style={[styles.muted, { fontSize: 13 }]}>
                  {p.isOwner
                    ? e.members.owner
                    : p.removed
                      ? e.removedMember
                      : p.kind === 'name'
                        ? e.members.plainName
                        : ''}
                </Text>
              </View>
              {owner && w && p.kind === 'name' && !p.removed && (
                <Chip
                  label={e.members.link}
                  selected={false}
                  onPress={() => setInvite({ id: p.id, name: p.name })}
                />
              )}
              {owner && w && !p.isOwner && !p.removed && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${e.members.remove}: ${p.name}`}
                  style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
                  onPress={() =>
                    NativeAlert.alert(
                      e.members.remove,
                      format(e.members.removeConfirm, { name: p.name }),
                      [
                        { text: e.form.cancel, style: 'cancel' },
                        {
                          text: e.members.remove,
                          style: 'destructive',
                          onPress: () =>
                            void act(() => session.expenses.removeParticipant(l.id, p.id)),
                        },
                      ],
                    )
                  }
                >
                  <Ionicons name="trash-outline" size={20} color={colors.danger} />
                </Pressable>
              )}
            </View>
          ))}
          {owner && w && !l.usage.participantsFull && (
            <>
              <Button
                label={e.invite.button}
                kind="secondary"
                onPress={() => setInvite('general')}
              />
              <Text style={styles.label}>{e.members.addNameLabel}</Text>
              <TextInput
                style={styles.input}
                value={newName}
                onChangeText={setNewName}
                maxLength={40}
              />
              <Text style={[styles.muted, { fontSize: 13 }]}>{e.members.addNameHint}</Text>
              <Button
                label={e.members.addName}
                kind="secondary"
                disabled={!newName.trim()}
                busy={busy}
                onPress={() =>
                  void act(
                    () => session.expenses.addName(l.id, newName),
                    () => setNewName(''),
                  )
                }
              />
            </>
          )}
          {owner && l.usage.participantsFull && (
            <Notice
              text={format(l.usage.premium ? e.limitParticipantsPremium : e.limitParticipants, {
                n: l.usage.maxParticipants,
              })}
            />
          )}
        </Section>

        <Card style={{ gap: 10 }}>
          {l.me && (
            <Toggle
              variant="switch"
              label={e.notifySwitch}
              description={e.notifyHint}
              value={l.me.notify}
              disabled={busy}
              onChange={(v) => void act(() => session.expenses.setNotify(l.id, v))}
            />
          )}
          <Button
            label={e.shareText}
            kind="secondary"
            onPress={() => void Share.share({ message: l.shareText }).catch(() => undefined)}
          />
          {!owner && l.me && !l.readOnly && (
            <>
              <Button
                label={e.leave}
                kind="secondary"
                disabled={!l.me.canLeave}
                onPress={() =>
                  NativeAlert.alert(e.leave, e.leaveConfirm, [
                    { text: e.form.cancel, style: 'cancel' },
                    {
                      text: e.leave,
                      style: 'destructive',
                      onPress: () =>
                        void act(
                          () => session.expenses.leave(l.id),
                          () => void load(),
                        ),
                    },
                  ])
                }
              />
              {!l.me.canLeave && <Text style={styles.muted}>{e.leaveBlocked}</Text>}
            </>
          )}
        </Card>
      </ScrollView>

      {w && (
        <View style={{ position: 'absolute', left: 16, right: 16, bottom: 24 }}>
          {l.usage.expensesFull ? (
            <Notice text={format(e.limitExpenses, { n: l.usage.maxExpenses })} />
          ) : (
            <Button label={e.add} onPress={() => setForm({})} />
          )}
        </View>
      )}

      <Sheet
        visible={!!form}
        title={form?.expense ? e.form.editTitle : e.form.newTitle}
        closeLabel={e.form.cancel}
        onClose={() => setForm(null)}
      >
        {form && (
          <ExpenseFormNative
            ledger={l}
            expense={form.expense}
            onSave={async (body) => {
              const ex = form.expense;
              await act(
                () =>
                  ex
                    ? session.expenses.updateExpense(l.id, ex.id, body)
                    : session.expenses.addExpense(l.id, body),
                () => setForm(null),
              );
            }}
            busy={busy}
            error={error}
          />
        )}
      </Sheet>

      <Sheet
        visible={!!detail}
        title={detail?.title ?? ''}
        closeLabel={e.detail.close}
        onClose={() => setDetail(null)}
      >
        {detail && (
          <>
            <Text style={{ fontSize: 24, fontWeight: '800', color: colors.text }}>
              {detail.amount}
            </Text>
            {detail.converted && (
              <Text style={styles.muted}>{`${e.detail.converted}: ${detail.tripAmount}`}</Text>
            )}
            {detail.rateLine && <Text style={styles.muted}>{detail.rateLine}</Text>}
            <Text style={{ color: colors.text }}>{`${e.form.paidBy} ${detail.payer}`}</Text>
            <Text style={{ color: colors.text }}>{`${detail.categoryLabel} · ${detail.date}`}</Text>
            {detail.description !== null && (
              <Text style={{ color: colors.text }}>{detail.description}</Text>
            )}
            <Text style={styles.label}>{e.detail.split}</Text>
            {detail.shares.map((s) => (
              <View
                key={s.participantId}
                style={{ flexDirection: 'row', justifyContent: 'space-between' }}
              >
                <Text style={{ color: colors.text }}>{s.name}</Text>
                <Text style={{ color: colors.text }}>{s.amount}</Text>
              </View>
            ))}
            {detail.canEdit && w ? (
              <>
                <Button
                  label={e.detail.edit}
                  kind="secondary"
                  onPress={() => {
                    const x = detail;
                    setDetail(null);
                    setForm({ expense: x });
                  }}
                />
                <Button
                  label={e.detail.delete}
                  kind="danger"
                  onPress={() =>
                    NativeAlert.alert(e.detail.delete, e.detail.deleteConfirm, [
                      { text: e.form.cancel, style: 'cancel' },
                      {
                        text: e.detail.delete,
                        style: 'destructive',
                        onPress: () =>
                          void act(
                            () => session.expenses.deleteExpense(l.id, detail.id),
                            () => setDetail(null),
                          ),
                      },
                    ])
                  }
                />
              </>
            ) : (
              <Text style={styles.muted}>{e.detail.whoCanEdit}</Text>
            )}
          </>
        )}
      </Sheet>

      <Sheet
        visible={invite !== null}
        title={e.invite.title}
        closeLabel={e.detail.close}
        onClose={() => setInvite(null)}
      >
        {invite !== null && (
          <InviteNative
            ledger={l}
            forParticipant={invite === 'general' ? null : invite}
            onRevoke={(id) =>
              void act(
                () => session.expenses.revokeInvite(l.id, id),
                () => void load(),
              )
            }
            message={message}
          />
        )}
      </Sheet>
    </View>
  );
}

function ExpenseFormNative({
  ledger: lg,
  expense,
  onSave,
  busy: saving,
  error: saveError,
}: {
  ledger: Ledger;
  expense?: LedgerExpense;
  onSave: (b: ExpenseBody) => Promise<void>;
  busy: boolean;
  error: string | null;
}) {
  const { t, locale } = useI18n();
  const e = t.expenses;
  const active = lg.participants.filter((p) => !p.removed);
  const me = lg.me?.participantId ?? active[0]?.id ?? '';
  const [amount, setAmount] = useState(expense ? centsToLocal(expense.amountCents, locale) : '');
  const [currency, setCurrency] = useState(expense?.currency ?? lg.currency);
  const [payerId, setPayerId] = useState(expense?.payerId ?? me);
  const [mode, setMode] = useState<'equal' | 'exact'>(expense?.splitMode ?? 'equal');
  const [chosen, setChosen] = useState<string[]>(
    expense ? expense.shares.map((s) => s.participantId) : active.map((p) => p.id),
  );
  const [exact, setExact] = useState<Record<string, string>>({});
  const [category, setCategory] = useState(expense?.category ?? 'other');
  const [spentOn, setSpentOn] = useState(expense?.spentOn ?? lg.today);
  const [note, setNote] = useState(expense?.description ?? '');
  const cents = amountToCents(amount);
  const exactSum = Object.values(exact).reduce((a, v) => a + (amountToCents(v) ?? 0), 0);
  return (
    <>
      <Text style={styles.label}>{e.form.amount}</Text>
      <TextInput
        style={[styles.input, { fontSize: 22, fontWeight: '700' }]}
        keyboardType="decimal-pad"
        autoFocus={!expense}
        value={amount}
        onChangeText={setAmount}
        placeholder={centsToLocal(0, locale)}
        accessibilityLabel={format(e.form.amountA11y, { currency })}
      />
      <View
        style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}
        accessibilityRole="radiogroup"
      >
        {EXPENSE_CURRENCIES.map((c) => (
          <Chip key={c} label={c} radio selected={currency === c} onPress={() => setCurrency(c)} />
        ))}
      </View>
      <Text style={styles.label}>{e.form.paidBy}</Text>
      <View
        style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}
        accessibilityRole="radiogroup"
      >
        {active.map((p) => (
          <Chip
            key={p.id}
            label={p.isMe ? e.you : p.name}
            radio
            selected={payerId === p.id}
            onPress={() => setPayerId(p.id)}
          />
        ))}
      </View>
      <Text style={styles.label}>{e.form.splitMode}</Text>
      <View style={{ flexDirection: 'row', gap: 8 }} accessibilityRole="radiogroup">
        <Chip
          label={e.form.splitEqual}
          radio
          selected={mode === 'equal'}
          onPress={() => setMode('equal')}
        />
        <Chip
          label={e.form.splitExact}
          radio
          selected={mode === 'exact'}
          onPress={() => setMode('exact')}
        />
      </View>
      <Text style={styles.label}>{e.form.splitAmong}</Text>
      {active.map((p) =>
        mode === 'equal' ? (
          <Toggle
            key={p.id}
            label={p.isMe ? e.you : p.name}
            value={chosen.includes(p.id)}
            onChange={(v) =>
              setChosen(
                v
                  ? active.map((x) => x.id).filter((x) => x === p.id || chosen.includes(x))
                  : chosen.filter((x) => x !== p.id),
              )
            }
          />
        ) : (
          <View key={p.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Text style={{ flex: 1, color: colors.text }}>{p.isMe ? e.you : p.name}</Text>
            <TextInput
              style={[styles.input, { width: 120, textAlign: 'right' }]}
              keyboardType="decimal-pad"
              accessibilityLabel={format(e.form.shareFor, { name: p.name })}
              value={exact[p.id] ?? ''}
              onChangeText={(v) => setExact({ ...exact, [p.id]: v })}
              placeholder={centsToLocal(0, locale)}
            />
          </View>
        ),
      )}
      {mode === 'exact' && cents !== null && (
        <Text
          style={{
            color: cents === exactSum ? colors.success : colors.warnText,
            fontWeight: '600',
          }}
        >
          {cents === exactSum
            ? e.form.matches
            : format(cents > exactSum ? e.form.remaining : e.form.over, {
                amount: `${centsToLocal(Math.abs(cents - exactSum), locale)} ${currency}`,
              })}
        </Text>
      )}
      <Text style={styles.label}>{e.form.category}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {EXPENSE_CATEGORIES.map((c) => (
          <Chip
            key={c}
            label={(e.category as Record<string, string>)[c] ?? c}
            selected={category === c}
            onPress={() => setCategory(c)}
          />
        ))}
      </View>
      <DateField label={e.form.date} value={spentOn} onChange={setSpentOn} />
      <Text style={styles.label}>{e.form.note}</Text>
      <TextInput
        style={styles.input}
        value={note}
        onChangeText={setNote}
        maxLength={120}
        placeholder={e.form.noteHint}
      />
      <Text style={[styles.muted, { fontSize: 12 }]}>{e.form.moneyTip}</Text>
      {saveError && <Notice tone="error" text={saveError} />}
      <Button
        label={expense ? e.form.saveEdit : e.form.save}
        busy={saving}
        onPress={() =>
          void onSave({
            payerId,
            amount,
            currency,
            category,
            spentOn,
            description: note,
            splitMode: mode,
            participantIds: mode === 'equal' ? chosen : undefined,
            shares: mode === 'exact' ? exact : undefined,
          })
        }
      />
    </>
  );
}

function InviteNative({
  ledger: lg,
  forParticipant,
  onRevoke,
  message,
}: {
  ledger: Ledger;
  forParticipant: { id: string; name: string } | null;
  onRevoke: (id: string) => void;
  message: (err: unknown) => string;
}) {
  const { t, locale } = useI18n();
  const e = t.expenses;
  const session = useSession();
  const [ttl, setTtl] = useState(7);
  const [uses, setUses] = useState(Math.min(5, Math.max(1, lg.usage.inviteUsesMax)));
  const [created, setCreated] = useState<{ url: string; code: string } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  if (created)
    return (
      <>
        <Text style={styles.label}>{e.invite.link}</Text>
        <Text selectable style={{ color: colors.text }}>
          {created.url}
        </Text>
        <Text style={styles.label}>{e.invite.code}</Text>
        <Text
          selectable
          accessibilityLabel={format(e.invite.codeA11y, { code: created.code.split('').join(' ') })}
          style={{ fontSize: 26, fontWeight: '800', letterSpacing: 3, color: colors.text }}
        >
          {created.code}
        </Text>
        <Button
          label={e.invite.share}
          onPress={() =>
            void Share.share({
              message: format(e.invite.shareMessage, { url: created.url, code: created.code }),
            }).catch(() => undefined)
          }
        />
        <Text style={styles.muted}>{e.invite.hint}</Text>
      </>
    );
  return (
    <>
      <Text style={styles.muted}>
        {forParticipant
          ? format(e.invite.forName, { name: forParticipant.name })
          : e.invite.general}
      </Text>
      <Text style={styles.label}>{e.invite.validFor}</Text>
      <View style={{ flexDirection: 'row', gap: 8 }} accessibilityRole="radiogroup">
        {INVITE_TTL_DAYS.map((d) => (
          <Chip
            key={d}
            label={plural(locale, e.invite.ttl, d)}
            radio
            selected={ttl === d}
            onPress={() => setTtl(d)}
          />
        ))}
      </View>
      {forParticipant ? (
        <Text style={styles.muted}>{e.invite.once}</Text>
      ) : (
        <Stepper
          label={e.invite.uses}
          value={uses}
          min={1}
          max={Math.max(1, lg.usage.inviteUsesMax)}
          onChange={setUses}
          decreaseLabel={e.invite.usesDecrease}
          increaseLabel={e.invite.usesIncrease}
        />
      )}
      <Text style={styles.muted}>{e.invite.hint}</Text>
      {err && <Notice tone="error" text={err} />}
      <Button
        label={e.invite.create}
        busy={creating}
        onPress={async () => {
          setCreating(true);
          setErr(null);
          try {
            const r = await session.expenses.createInvite(lg.id, {
              ttlDays: ttl,
              maxUses: forParticipant ? 1 : uses,
              participantId: forParticipant?.id ?? null,
            });
            setCreated({ url: r.invite.url, code: r.invite.code });
          } catch (x) {
            setErr(message(x));
          } finally {
            setCreating(false);
          }
        }}
      />
      {!forParticipant && (
        <>
          <Text style={styles.label}>{e.invite.active}</Text>
          {lg.invites.length === 0 ? (
            <Text style={styles.muted}>{e.invite.none}</Text>
          ) : (
            lg.invites.map((i) => (
              <View key={i.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Text style={{ flex: 1, color: colors.text }}>
                  {[i.forName, i.line, i.statusLabel].filter(Boolean).join(' · ')}
                </Text>
                {i.status === 'ok' && (
                  <Chip label={e.invite.revoke} selected={false} onPress={() => onRevoke(i.id)} />
                )}
              </View>
            ))
          )}
        </>
      )}
    </>
  );
}

/** Balance line of a trip / plan ledger, or whether the user may start or join one. */
function useExpensesEntry(subject: Subject) {
  const { kind, id } = subject;
  const { t } = useI18n();
  const e = t.expenses;
  const session = useSession();
  const [info, setInfo] = useState<
    | { kind: 'ledger'; balance: string; total: string; direction: string }
    | { kind: 'start' | 'join' }
    | null
  >(null);
  useEffect(() => {
    let live = true;
    session.expenses
      .forSubject({ kind, id })
      .then((r) => {
        if (!live) return;
        if (r.ledger)
          setInfo({
            kind: 'ledger',
            balance:
              r.ledger.me && r.ledger.me.balanceCents !== 0
                ? format(e.card.yourBalance, { balance: r.ledger.me.balance })
                : e.card.settled,
            total: r.ledger.total,
            direction: r.ledger.direction,
          });
        else if (r.canStart) setInfo({ kind: 'start' });
        else if (r.canJoin) setInfo({ kind: 'join' });
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [session.expenses, kind, id]);
  const route =
    subject.kind === 'trip'
      ? `/trips/${subject.id}/expenses`
      : `/buddy/plans/${subject.id}/expenses`;
  return { info, route };
}

/** "Xərclər" as a row of the trip page's Planlama list. */
export function ExpensesRow({ subject, icon }: { subject: Subject; icon?: ReactNode }) {
  const { t } = useI18n();
  const e = t.expenses;
  const router = useRouter();
  const { info, route } = useExpensesEntry(subject);
  if (!info) return null;
  return (
    <ListRow
      icon={icon}
      title={e.card.title}
      subtitle={
        info.kind === 'ledger' ? info.balance : info.kind === 'join' ? e.joinButton : e.card.start
      }
      value={info.kind === 'ledger' ? info.total : undefined}
      onPress={() => router.push(route as never)}
    />
  );
}

/** "Xərclər" card on the plan screen: balance + open, or start / join; hidden otherwise. */
export function ExpensesEntry({ subject }: { subject: Subject }) {
  const { t } = useI18n();
  const e = t.expenses;
  const router = useRouter();
  const { info, route } = useExpensesEntry(subject);
  if (!info) return null;
  return (
    <Section title={e.card.title}>
      {info.kind === 'ledger' ? (
        <>
          <Text style={{ fontWeight: '700', color: dirColor(info.direction) }}>{info.balance}</Text>
          <Text style={styles.muted}>{info.total}</Text>
        </>
      ) : (
        <Text style={styles.muted}>
          {info.kind === 'join' ? e.card.joinHint : e.card.startHint}
        </Text>
      )}
      <Button
        label={
          info.kind === 'ledger' ? e.card.open : info.kind === 'join' ? e.joinButton : e.card.start
        }
        onPress={() => router.push(route as never)}
      />
    </Section>
  );
}
