import { createECDH, randomBytes } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { generateVAPIDKeys } from 'web-push';
import { createNotifiers } from './factory';
import type { NotificationMessage, Recipient } from './notify';
import {
  TelegramApiError,
  TelegramClient,
  TelegramNotifier,
  handleTelegramUpdate,
  isButtonUrl,
  parseBotCommand,
  type TelegramLinkStore,
  type TelegramUpdate,
} from './telegram';
import { WebPushNotifier, isValidPushEndpoint } from './web-push';

const msg: NotificationMessage = {
  subject: 'GYD → TBS: $90',
  text: 'Now $90',
  url: 'https://app.test/az/alerts/1',
  linkLabel: 'Open',
};
const recipient = (over: Partial<Recipient> = {}): Recipient => ({
  email: null,
  telegramChatId: null,
  pushSubscriptions: [],
  ...over,
});

const tgFetch = (result: unknown = true, ok = true, status = 200) =>
  vi.fn(async (_url: string, _init: { body: string }) => ({
    ok,
    status,
    json: async () =>
      ok
        ? { ok: true, result }
        : { ok: false, description: 'Forbidden: bot was blocked by the user' },
  }));

describe('TelegramClient', () => {
  it('needs a token and posts JSON to the method URL', async () => {
    expect(() => new TelegramClient('')).toThrow(/TELEGRAM_BOT_TOKEN/);
    const f = tgFetch();
    await new TelegramClient('123:abc', f).sendMessage(42, 'hi', {
      text: 'Open',
      url: 'https://x.test',
    });
    const [url, init] = f.mock.calls[0] as [string, { body: string }];
    expect(url).toBe('https://api.telegram.org/bot123:abc/sendMessage');
    expect(JSON.parse(init.body)).toMatchObject({
      chat_id: 42,
      text: 'hi',
      reply_markup: { inline_keyboard: [[{ text: 'Open', url: 'https://x.test' }]] },
    });
  });
  it('turns API errors into TelegramApiError without leaking the token', async () => {
    const c = new TelegramClient('123:secret', tgFetch(null, false, 403));
    const err = await c.sendMessage(1, 'x').catch((e: unknown) => e);
    expect(err).toBeInstanceOf(TelegramApiError);
    expect(String((err as Error).message)).not.toContain('secret');
    expect((err as TelegramApiError).status).toBe(403);
  });
});

describe('TelegramNotifier', () => {
  it('reaches linked users and adds a link button for public https URLs', async () => {
    const f = tgFetch();
    const n = new TelegramNotifier(new TelegramClient('t', f));
    expect(n.canReach(recipient())).toBe(false);
    await n.send(recipient({ telegramChatId: '42' }), msg);
    const body = JSON.parse((f.mock.calls[0] as [string, { body: string }])[1].body);
    expect(body.text).toBe('GYD → TBS: $90\n\nNow $90');
    expect(body.reply_markup.inline_keyboard[0][0].url).toBe(msg.url);
  });
  it('puts localhost links in the text (Telegram refuses them as buttons)', async () => {
    const f = tgFetch();
    await new TelegramNotifier(new TelegramClient('t', f)).send(
      recipient({ telegramChatId: '1' }),
      { ...msg, url: 'http://localhost:3000/az/alerts/1' },
    );
    const body = JSON.parse((f.mock.calls[0] as [string, { body: string }])[1].body);
    expect(body.reply_markup).toBeUndefined();
    expect(body.text).toContain('http://localhost:3000/az/alerts/1');
    expect(isButtonUrl('https://127.0.0.1/x')).toBe(false);
  });
});

describe('bot commands', () => {
  it.each([
    ['/start abc_DEF-1', { kind: 'start', token: 'abc_DEF-1' }],
    ['/start', { kind: 'start', token: null }],
    ['/start bad$token', { kind: 'start', token: null }],
    ['/start@TravelAppBot tok', { kind: 'start', token: 'tok' }],
    ['/stop', { kind: 'stop' }],
    ['/help', { kind: 'help' }],
    ['hello', { kind: 'other' }],
    [undefined, { kind: 'other' }],
  ])('parses %s', (text, expected) => {
    expect(parseBotCommand(text)).toEqual(expected);
  });
});

describe('handleTelegramUpdate', () => {
  const texts = (l: string | undefined) => ({
    linked: `linked:${l}`,
    invalidLink: `invalid:${l}`,
    unlinked: `unlinked:${l}`,
    notLinked: `notlinked:${l}`,
    help: `help:${l}`,
  });
  const store = (over: Partial<TelegramLinkStore> = {}): TelegramLinkStore => ({
    consumeLinkToken: vi.fn(async () => ({ userId: 'u1', locale: 'ru' })),
    linkChat: vi.fn(async () => undefined),
    unlinkChat: vi.fn(async () => ({ locale: 'az' })),
    localeForChat: vi.fn(async () => null),
    ...over,
  });
  const update = (text: string, type = 'private'): TelegramUpdate => ({
    update_id: 1,
    message: { message_id: 1, text, chat: { id: 77, type }, from: { language_code: 'en' } },
  });

  it('links the chat with a valid token and answers in the account language', async () => {
    const client = { sendMessage: vi.fn(async () => true) };
    const s = store();
    expect(await handleTelegramUpdate(update('/start tok'), { client, store: s, texts })).toBe(
      'linked',
    );
    expect(s.linkChat).toHaveBeenCalledWith('u1', '77');
    expect(client.sendMessage).toHaveBeenCalledWith('77', 'linked:ru');
  });
  it('refuses unknown tokens', async () => {
    const client = { sendMessage: vi.fn(async () => true) };
    const s = store({ consumeLinkToken: vi.fn(async () => null) });
    expect(await handleTelegramUpdate(update('/start nope'), { client, store: s, texts })).toBe(
      'invalid',
    );
    expect(s.linkChat).not.toHaveBeenCalled();
    expect(client.sendMessage).toHaveBeenCalledWith('77', 'invalid:en');
  });
  it('unlinks on /stop, answers help otherwise, ignores groups', async () => {
    const client = { sendMessage: vi.fn(async () => true) };
    expect(await handleTelegramUpdate(update('/stop'), { client, store: store(), texts })).toBe(
      'unlinked',
    );
    expect(client.sendMessage).toHaveBeenLastCalledWith('77', 'unlinked:az');
    expect(await handleTelegramUpdate(update('hi'), { client, store: store(), texts })).toBe(
      'help',
    );
    expect(client.sendMessage).toHaveBeenLastCalledWith('77', 'help:en');
    expect(
      await handleTelegramUpdate(update('/start tok', 'group'), { client, store: store(), texts }),
    ).toBe('ignored');
  });
});

describe('WebPushNotifier', () => {
  const vapid = { subject: 'mailto:ops@example.test', ...generateVAPIDKeys() };
  const browserSub = () => {
    const ecdh = createECDH('prime256v1');
    ecdh.generateKeys();
    return {
      endpoint: `https://fcm.googleapis.com/fcm/send/${randomBytes(6).toString('hex')}`,
      p256dh: ecdh.getPublicKey().toString('base64url'),
      auth: randomBytes(16).toString('base64url'),
    };
  };

  it('sends an encrypted, VAPID-signed request', async () => {
    const f = vi.fn(
      async (
        _u: string,
        _i: { method: string; headers: Record<string, string>; body: Uint8Array | null },
      ) => ({ ok: true, status: 201 }),
    );
    const sub = browserSub();
    await new WebPushNotifier(vapid, undefined, f).send(
      recipient({ pushSubscriptions: [sub] }),
      msg,
    );
    const [url, init] = f.mock.calls[0] as [
      string,
      { method: string; headers: Record<string, string>; body: Uint8Array },
    ];
    expect(url).toBe(sub.endpoint);
    expect(init.method).toBe('POST');
    expect(init.headers.Authorization).toMatch(/^vapid t=.+, k=/);
    expect(init.headers['Content-Encoding']).toBe('aes128gcm');
    // Payload is encrypted: the subject must not appear in clear text.
    expect(Buffer.from(init.body).toString('utf8')).not.toContain('GYD');
  });

  it('removes gone subscriptions and fails when none delivered', async () => {
    const gone = vi.fn(async () => undefined);
    const n = new WebPushNotifier(vapid, gone, async () => ({ ok: false, status: 410 }));
    const sub = browserSub();
    await expect(n.send(recipient({ pushSubscriptions: [sub] }), msg)).rejects.toThrow();
    expect(gone).toHaveBeenCalledWith(sub.endpoint);
  });

  it('succeeds if at least one device accepted', async () => {
    let call = 0;
    const n = new WebPushNotifier(vapid, undefined, async () => ({
      ok: call++ > 0,
      status: call > 1 ? 201 : 500,
    }));
    await expect(
      n.send(recipient({ pushSubscriptions: [browserSub(), browserSub()] }), msg),
    ).resolves.toBeUndefined();
  });

  it('validates endpoints', () => {
    expect(isValidPushEndpoint('https://updates.push.services.mozilla.com/wpush/v2/x')).toBe(true);
    expect(isValidPushEndpoint('http://evil.test/x')).toBe(false);
    expect(isValidPushEndpoint('nope')).toBe(false);
  });
});

describe('createNotifiers', () => {
  it('adds real channels when configured, console mock for email otherwise', () => {
    expect(createNotifiers({}).map((n) => n.name)).toEqual(['expo', 'console']);
    expect(createNotifiers({ EXPO_PUSH: 'off' }).map((n) => n.name)).toEqual(['console']);
    const { publicKey, privateKey } = generateVAPIDKeys();
    const names = createNotifiers({
      TELEGRAM_BOT_TOKEN: 't',
      NEXT_PUBLIC_VAPID_PUBLIC_KEY: publicKey,
      VAPID_PRIVATE_KEY: privateKey,
      VAPID_SUBJECT: 'mailto:a@b.c',
    }).map((n) => n.name);
    expect(names).toEqual(['telegram', 'webpush', 'expo', 'console']);
  });
});
