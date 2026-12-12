import { ProviderNotConfiguredError } from '../providers/errors';
import type { NotificationMessage, Notifier, Recipient } from './notify';

type FetchLike = (
  url: string,
  init: { method: string; headers: Record<string, string>; body: string; signal?: AbortSignal },
) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;

export interface TelegramUpdate {
  update_id: number;
  message?: {
    message_id: number;
    text?: string;
    chat: { id: number; type: string };
    from?: { language_code?: string };
  };
}

export class TelegramApiError extends Error {
  constructor(
    readonly method: string,
    readonly status: number,
    readonly description: string,
  ) {
    super(`Telegram ${method} failed (${status}): ${description}`);
    this.name = 'TelegramApiError';
  }
}

/** Thin Telegram Bot API client. The token is only ever in the request URL path, never logged. */
export class TelegramClient {
  static readonly API = 'https://api.telegram.org';

  constructor(
    private readonly token: string | undefined = process.env.TELEGRAM_BOT_TOKEN,
    private readonly fetchImpl: FetchLike = globalThis.fetch as unknown as FetchLike,
  ) {
    if (!token) throw new ProviderNotConfiguredError('TelegramClient', 'TELEGRAM_BOT_TOKEN');
  }

  async call<T>(method: string, params: Record<string, unknown>, signal?: AbortSignal): Promise<T> {
    const res = await this.fetchImpl(`${TelegramClient.API}/bot${this.token}/${method}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
      signal,
    });
    const body = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      result?: T;
      description?: string;
    };
    if (!res.ok || !body.ok)
      throw new TelegramApiError(method, res.status, body.description ?? 'unknown error');
    return body.result as T;
  }

  sendMessage(chatId: string | number, text: string, button?: { text: string; url: string }) {
    return this.call('sendMessage', {
      chat_id: chatId,
      text,
      link_preview_options: { is_disabled: true },
      ...(button
        ? { reply_markup: { inline_keyboard: [[{ text: button.text, url: button.url }]] } }
        : {}),
    });
  }

  getUpdates(offset: number, timeoutSeconds: number, signal?: AbortSignal) {
    return this.call<TelegramUpdate[]>(
      'getUpdates',
      { offset, timeout: timeoutSeconds, allowed_updates: ['message'] },
      signal,
    );
  }

  deleteWebhook() {
    return this.call('deleteWebhook', { drop_pending_updates: false });
  }
}

/** Telegram only allows https:// (not localhost) links in inline buttons. */
export function isButtonUrl(url: string): boolean {
  try {
    const u = new URL(url);
    return u.protocol === 'https:' && u.hostname !== 'localhost' && !/^127\./.test(u.hostname);
  } catch {
    return false;
  }
}

export class TelegramNotifier implements Notifier {
  readonly channel = 'telegram' as const;
  readonly name = 'telegram';

  constructor(private readonly client: TelegramClient) {}

  canReach(r: Recipient) {
    return r.telegramChatId !== null;
  }

  async send(r: Recipient, m: NotificationMessage) {
    const text = `${m.subject}\n\n${m.text}`;
    if (isButtonUrl(m.url))
      await this.client.sendMessage(r.telegramChatId as string, text, {
        text: m.linkLabel,
        url: m.url,
      });
    else await this.client.sendMessage(r.telegramChatId as string, `${text}\n\n${m.url}`);
  }
}

/** /start payload alphabet and length allowed by Telegram deep links. */
export const START_PAYLOAD = /^[A-Za-z0-9_-]{1,64}$/;

export type BotCommand =
  { kind: 'start'; token: string | null } | { kind: 'stop' } | { kind: 'help' } | { kind: 'other' };

export function parseBotCommand(text: string | undefined): BotCommand {
  const m = /^\/(\w+)(?:@\w+)?(?:\s+(\S+))?\s*$/.exec((text ?? '').trim());
  if (!m) return { kind: 'other' };
  const [, cmd, arg] = m;
  if (cmd === 'start') return { kind: 'start', token: arg && START_PAYLOAD.test(arg) ? arg : null };
  if (cmd === 'stop') return { kind: 'stop' };
  if (cmd === 'help') return { kind: 'help' };
  return { kind: 'other' };
}

export interface TelegramLinkStore {
  /** Consumes a one-time link token; returns the user it belongs to, or null if invalid/expired/used. */
  consumeLinkToken(token: string, now: Date): Promise<{ userId: string; locale: string } | null>;
  linkChat(userId: string, chatId: string): Promise<void>;
  /** Unlinks whichever user owns this chat; returns their locale if one was linked. */
  unlinkChat(chatId: string): Promise<{ locale: string } | null>;
  localeForChat(chatId: string): Promise<string | null>;
}

export interface BotTexts {
  linked: string;
  invalidLink: string;
  unlinked: string;
  notLinked: string;
  help: string;
}

/**
 * Handles one update: /start <token> links the chat to the account, /stop unlinks,
 * anything else gets help. Only private chats are accepted.
 */
export async function handleTelegramUpdate(
  update: TelegramUpdate,
  deps: {
    client: Pick<TelegramClient, 'sendMessage'>;
    store: TelegramLinkStore;
    texts: (locale: string | undefined) => BotTexts;
    now?: Date;
  },
): Promise<'linked' | 'invalid' | 'unlinked' | 'help' | 'ignored'> {
  const msg = update.message;
  if (!msg || msg.chat.type !== 'private') return 'ignored';
  const chatId = String(msg.chat.id);
  const cmd = parseBotCommand(msg.text);
  const fallbackLocale = msg.from?.language_code;

  if (cmd.kind === 'start' && cmd.token) {
    const link = await deps.store.consumeLinkToken(cmd.token, deps.now ?? new Date());
    if (!link) {
      await deps.client.sendMessage(chatId, deps.texts(fallbackLocale).invalidLink);
      return 'invalid';
    }
    await deps.store.linkChat(link.userId, chatId);
    await deps.client.sendMessage(chatId, deps.texts(link.locale).linked);
    return 'linked';
  }
  if (cmd.kind === 'stop') {
    const was = await deps.store.unlinkChat(chatId);
    await deps.client.sendMessage(
      chatId,
      was ? deps.texts(was.locale).unlinked : deps.texts(fallbackLocale).notLinked,
    );
    return 'unlinked';
  }
  const locale = (await deps.store.localeForChat(chatId)) ?? fallbackLocale;
  await deps.client.sendMessage(chatId, deps.texts(locale).help);
  return 'help';
}
