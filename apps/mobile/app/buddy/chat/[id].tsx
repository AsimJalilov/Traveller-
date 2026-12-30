import { useFocusEffect, useLocalSearchParams, useNavigation, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Platform, Pressable, TextInput, View } from 'react-native';
import { Text } from '@/themed-text';
import { ApiError, errorMessageKey, type Conversation } from '@/api-core';
import { placeLabel } from '@/buddy-ui';
import { useI18n } from '@/i18n';
import { format, formatDate, formatDateTime } from '@/i18n-core';
import { useSession } from '@/session';
import { colors } from '@/theme';
import { Button, ErrorState, Loading, Notice, SignInPrompt, styles } from '@/ui';

/** New messages are picked up every few seconds while the chat is on screen. */
const POLL_MS = 8000;

export default function ChatScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, locale } = useI18n();
  const session = useSession();
  const router = useRouter();
  const navigation = useNavigation();
  const c = t.buddy.chat;
  const [chat, setChat] = useState<Conversation | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [sendError, setSendError] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const list = useRef<FlatList<Conversation['messages'][number]>>(null);

  const load = useCallback(async () => {
    try {
      setChat(await session.more.chat(id));
      setLoadError(null);
    } catch (e) {
      setLoadError(
        e instanceof ApiError && e.status === 404
          ? t.buddy.errors.join.notFound
          : t.mobile.common[errorMessageKey(e) ?? 'networkError'],
      );
    }
  }, [id, session.more, t]);

  useFocusEffect(
    useCallback(() => {
      if (!session.me) return undefined;
      void load();
      const timer = setInterval(() => void load(), POLL_MS);
      return () => clearInterval(timer);
    }, [load, session.me]),
  );

  const otherName = chat?.other.displayName ?? '';
  useEffect(() => {
    if (chat) navigation.setOptions({ title: format(c.with, { name: otherName }) });
  }, [c.with, chat, navigation, otherName]);

  if (!session.me) return <SignInPrompt />;
  if (loadError && !chat) return <ErrorState message={loadError} onRetry={() => void load()} />;
  if (!chat) return <Loading />;

  const send = async () => {
    const body = text.trim();
    if (!body) return;
    setBusy(true);
    setSendError(null);
    try {
      await session.more.sendChat(chat.requestId, body);
      setText('');
      await load();
      list.current?.scrollToEnd({ animated: true });
    } catch (e) {
      const errs = t.buddy.errors;
      if (e instanceof ApiError && e.errors?.body === 'tooLong') setSendError(errs.tooLong);
      else if (e instanceof ApiError && e.errors?.body) setSendError(errs.empty);
      else if (e instanceof ApiError && e.code === 'chat_limit') setSendError(errs.chatLimit);
      else if (e instanceof ApiError && e.code === 'closed') {
        setSendError(errs.closed);
        await load();
      } else setSendError(t.mobile.common[errorMessageKey(e) ?? 'networkError']);
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}
    >
      <FlatList
        ref={list}
        data={chat.messages}
        keyExtractor={(m) => m.id}
        contentContainerStyle={{ padding: 16, gap: 8 }}
        onContentSizeChange={() => list.current?.scrollToEnd({ animated: false })}
        ListHeaderComponent={
          <View style={{ gap: 8, paddingBottom: 8 }}>
            <Pressable
              accessibilityRole="button"
              onPress={() =>
                router.push({ pathname: '/buddy/plans/[id]', params: { id: chat.plan.id } })
              }
            >
              <Text style={{ color: colors.brand, fontWeight: '600' }}>
                {`${placeLabel(locale, chat.plan.destinationCode, chat.plan.city)} · ${formatDate(locale, chat.plan.startDate)} – ${formatDate(locale, chat.plan.endDate)}`}
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() =>
                router.push({ pathname: '/buddy/members/[id]', params: { id: chat.other.id } })
              }
            >
              <Text style={{ color: colors.brand }}>{t.mobile.buddy.profile}</Text>
            </Pressable>
            <Notice text={c.safety} />
          </View>
        }
        ListEmptyComponent={<Text style={styles.muted}>{c.empty}</Text>}
        renderItem={({ item }) => (
          <View style={{ alignItems: item.mine ? 'flex-end' : 'flex-start', gap: 4 }}>
            <View
              style={{
                maxWidth: '85%',
                borderRadius: 16,
                paddingHorizontal: 12,
                paddingVertical: 8,
                backgroundColor: item.mine ? colors.brand : colors.card,
                borderWidth: item.mine ? 0 : 1,
                borderColor: colors.border,
              }}
            >
              <Text style={{ color: item.mine ? colors.onFill : colors.text, fontSize: 16 }}>
                {item.body}
              </Text>
            </View>
            <Text style={{ color: colors.muted, fontSize: 12 }}>
              {`${item.mine ? `${c.you} · ` : ''}${formatDateTime(locale, item.createdAt)}`}
            </Text>
            {item.risks.map((r) => (
              <View key={r} style={{ maxWidth: '85%' }}>
                <Notice text={c.risk[r]} />
              </View>
            ))}
          </View>
        )}
      />
      <View
        style={{
          borderTopWidth: 1,
          borderColor: colors.border,
          backgroundColor: colors.card,
          padding: 12,
          gap: 8,
        }}
      >
        {sendError ? <Notice text={sendError} tone="error" /> : null}
        {chat.access === 'open' ? (
          <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-end' }}>
            <TextInput
              value={text}
              onChangeText={setText}
              placeholder={c.placeholder}
              accessibilityLabel={c.label}
              multiline
              maxLength={2000}
              style={[styles.input, { flex: 1, maxHeight: 120 }]}
            />
            <Button label={c.send} busy={busy} onPress={() => void send()} />
          </View>
        ) : (
          <Text style={styles.muted}>{c.readOnly}</Text>
        )}
      </View>
    </KeyboardAvoidingView>
  );
}
