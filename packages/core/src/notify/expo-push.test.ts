import { describe, expect, it } from 'vitest';
import { ExpoPushNotifier, isExpoPushToken } from './expo-push';
import { dispatchNotification, type Recipient } from './notify';
import { WebPushNotifier } from './web-push';

const app = { endpoint: 'ExponentPushToken[abcdefghijklmnop]', p256dh: '', auth: '' };
const browser = { endpoint: 'https://push.example/x', p256dh: 'k', auth: 'a' };
const msg = {
  subject: 'Price drop',
  text: 'GYD→IST $99',
  url: 'https://t.app/az/alerts/1',
  linkLabel: 'Open',
};

function fakeFetch(data: unknown, status = 200) {
  const calls: { url: string; headers: Record<string, string>; body: unknown }[] = [];
  const fn = async (url: string, init: { headers: Record<string, string>; body: string }) => {
    calls.push({ url, headers: init.headers, body: JSON.parse(init.body) });
    return { ok: status < 300, status, json: async () => data };
  };
  return { fn, calls };
}

describe('Expo push', () => {
  it('recognises app tokens', () => {
    expect(isExpoPushToken(app.endpoint)).toBe(true);
    expect(isExpoPushToken('ExpoPushToken[abcdefghijkl]')).toBe(true);
    expect(isExpoPushToken('https://fcm.googleapis.com/x')).toBe(false);
    expect(isExpoPushToken('ExponentPushToken[]')).toBe(false);
  });

  it('sends only to app tokens, with the link in data', async () => {
    const { fn, calls } = fakeFetch({ data: [{ status: 'ok' }] });
    const n = new ExpoPushNotifier('tok', undefined, fn);
    const r: Recipient = { email: null, telegramChatId: null, pushSubscriptions: [browser, app] };
    expect(n.canReach(r)).toBe(true);
    await n.send(r, msg);
    expect(calls[0]?.headers.Authorization).toBe('Bearer tok');
    expect(calls[0]?.body).toEqual([
      {
        to: app.endpoint,
        title: 'Price drop',
        body: 'GYD→IST $99',
        data: { url: msg.url },
        sound: 'default',
      },
    ]);
  });

  it('removes unregistered devices and fails so the next channel is tried', async () => {
    const gone: string[] = [];
    const { fn } = fakeFetch({
      data: [{ status: 'error', message: 'gone', details: { error: 'DeviceNotRegistered' } }],
    });
    const n = new ExpoPushNotifier(undefined, async (t) => void gone.push(t), fn);
    const r: Recipient = { email: 'a@b.c', telegramChatId: null, pushSubscriptions: [app] };
    const result = await dispatchNotification(['push'], r, msg, [n]);
    expect(result.sent).toBe(false);
    expect(gone).toEqual([app.endpoint]);
  });

  it('web push ignores app tokens', () => {
    const web = new WebPushNotifier({ subject: 'mailto:a@b.c', publicKey: 'x', privateKey: 'y' });
    expect(web.canReach({ email: null, telegramChatId: null, pushSubscriptions: [app] })).toBe(
      false,
    );
    expect(
      new ExpoPushNotifier(undefined).canReach({
        email: null,
        telegramChatId: null,
        pushSubscriptions: [browser],
      }),
    ).toBe(false);
  });
});
