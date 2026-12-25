import { describe, expect, it, vi } from 'vitest';
import { ProviderNotConfiguredError } from '../providers/errors';
import {
  ConsoleNotifier,
  ResendEmailNotifier,
  dispatchNotification,
  escapeHtml,
  type Notifier,
  type Recipient,
} from '../notify/notify';
import { createNotifiers } from '../notify/factory';
import type { FlightProvider } from '../travel/providers';
import { checkAlert, type AlertRecord, type AlertStore } from './check';
import { alertWindow, evaluateAlert, parseHours, priceChange, type AlertState } from './evaluate';

const now = new Date('2027-01-10T12:00:00Z');
const base: AlertState = {
  maxPriceCents: 10_000,
  dropPercent: null,
  lastNotifiedAt: null,
  lastNotifiedPriceCents: null,
};

describe('evaluateAlert', () => {
  it('notifies when the price reaches the target', () => {
    expect(evaluateAlert(base, 10_000, null, now)).toMatchObject({
      notify: true,
      reason: 'target',
    });
    expect(evaluateAlert(base, 10_001, null, now).notify).toBe(false);
    expect(evaluateAlert(base, null, null, now).notify).toBe(false);
  });

  it('notifies on a big enough drop vs the baseline', () => {
    const a = { ...base, maxPriceCents: 5_000, dropPercent: 10 };
    expect(evaluateAlert(a, 18_000, 20_000, now)).toMatchObject({
      notify: true,
      reason: 'drop',
      referenceCents: 20_000,
    });
    expect(evaluateAlert(a, 18_500, 20_000, now).notify).toBe(false);
    expect(evaluateAlert(a, 18_000, null, now).notify).toBe(false);
  });

  it('measures later drops against the last notified price', () => {
    const a = {
      ...base,
      maxPriceCents: 5_000,
      dropPercent: 10,
      lastNotifiedPriceCents: 18_000,
      lastNotifiedAt: new Date('2027-01-01'),
    };
    expect(evaluateAlert(a, 16_500, 20_000, now).notify).toBe(false); // 8.3% below 180
    expect(evaluateAlert(a, 16_200, 20_000, now)).toMatchObject({
      notify: true,
      referenceCents: 18_000,
    });
  });

  it('does not repeat for the same or higher price, and respects the cooldown', () => {
    const notified = {
      ...base,
      lastNotifiedPriceCents: 9_000,
      lastNotifiedAt: new Date('2027-01-10T06:00:00Z'),
    };
    expect(
      evaluateAlert({ ...notified, lastNotifiedAt: new Date('2027-01-01') }, 9_000, null, now)
        .notify,
    ).toBe(false);
    expect(evaluateAlert(notified, 8_000, null, now).notify).toBe(false); // 6h < 12h cooldown
    expect(evaluateAlert(notified, 8_000, null, now, 4).notify).toBe(true);
  });
});

describe('price rises and drops (owner: "qiymət 15% endi / qalxdı")', () => {
  const watch: AlertState = { ...base, maxPriceCents: 5_000, dropPercent: 15, notifyRise: true };

  it('tells the user when the price goes up by the threshold', () => {
    expect(evaluateAlert(watch, 23_000, 20_000, now)).toEqual({
      notify: true,
      reason: 'rise',
      referenceCents: 20_000,
    });
    expect(evaluateAlert(watch, 22_900, 20_000, now).notify).toBe(false); // +14.5%
  });

  it('ignores rises when the user only wants drops', () => {
    expect(evaluateAlert({ ...watch, notifyRise: false }, 30_000, 20_000, now).notify).toBe(false);
    expect(evaluateAlert({ ...watch, dropPercent: null }, 30_000, 20_000, now).notify).toBe(false);
  });

  it('measures each move from the last notified price', () => {
    const afterRise = {
      ...watch,
      lastNotifiedPriceCents: 23_000,
      lastNotifiedAt: new Date('2027-01-01'),
    };
    // 23 000 -> 19 550 is a 15% drop, even though it is still below the first price.
    expect(evaluateAlert(afterRise, 19_550, 20_000, now)).toMatchObject({
      reason: 'drop',
      referenceCents: 23_000,
    });
    expect(evaluateAlert(afterRise, 26_450, 20_000, now)).toMatchObject({ reason: 'rise' });
    expect(evaluateAlert(afterRise, 24_000, 20_000, now).notify).toBe(false);
  });

  it('keeps the reference on a target hit after a drop', () => {
    expect(evaluateAlert({ ...watch, maxPriceCents: 18_000 }, 17_000, 20_000, now)).toEqual({
      notify: true,
      reason: 'target',
      referenceCents: 20_000,
    });
  });

  it('respects the cooldown for rises too', () => {
    const recent = { ...watch, lastNotifiedPriceCents: 20_000, lastNotifiedAt: now };
    expect(evaluateAlert(recent, 30_000, 20_000, now).notify).toBe(false);
  });

  it('computes the signed change', () => {
    expect(priceChange(38_200, 45_000)).toEqual({ amountCents: -6_800, percent: -15 });
    expect(priceChange(51_750, 45_000)).toEqual({ amountCents: 6_750, percent: 15 });
    expect(priceChange(100, null)).toBeNull();
  });
});

describe('alertWindow', () => {
  it('clamps the start to today and computes flexibility', () => {
    expect(alertWindow('2027-01-05', '2027-01-20', '2027-01-10')).toEqual({
      start: '2027-01-10',
      flexDays: 10,
    });
    expect(alertWindow('2027-02-01', '2027-02-03', '2027-01-10')).toEqual({
      start: '2027-02-01',
      flexDays: 2,
    });
    expect(alertWindow('2027-01-01', '2027-01-09', '2027-01-10')).toBeNull();
  });
  it('parses hour settings', () => {
    expect(parseHours('3', 6)).toBe(3);
    expect(parseHours('0', 6)).toBe(6);
    expect(parseHours(undefined, 6)).toBe(6);
  });
});

const recipient: Recipient = {
  email: 'a@example.com',
  telegramChatId: null,
  pushSubscriptions: [],
};
const msg = { subject: 'S', text: 'T <b>', url: 'https://x.test/a', linkLabel: 'Open' };
const fake = (channel: Notifier['channel'], name: string, fail = false, reach = true) => {
  const sent: string[] = [];
  const n: Notifier & { sent: string[] } = {
    channel,
    name,
    sent,
    canReach: () => reach,
    send: async () => {
      if (fail) throw new Error('down');
      sent.push(name);
    },
  };
  return n;
};

describe('dispatchNotification', () => {
  it('prefers telegram, then push, then email', async () => {
    const tg = fake('telegram', 'tg');
    const mail = fake('email', 'mail');
    const r = await dispatchNotification(['email', 'telegram'], recipient, msg, [mail, tg]);
    expect(r).toMatchObject({ sent: true, channel: 'telegram' });
    expect(mail.sent).toEqual([]);
  });
  it('falls back when a channel fails or is unreachable', async () => {
    const tg = fake('telegram', 'tg', true);
    const push = fake('push', 'push', false, false);
    const mail = fake('email', 'mail');
    const r = await dispatchNotification(['telegram', 'push', 'email'], recipient, msg, [
      tg,
      push,
      mail,
    ]);
    expect(r).toMatchObject({ sent: true, channel: 'email', errors: ['tg: down'] });
  });
  it('only uses channels the user chose', async () => {
    const r = await dispatchNotification(['telegram'], recipient, msg, [fake('email', 'mail')]);
    expect(r.sent).toBe(false);
  });
});

describe('notifiers', () => {
  it('console notifier records without logging the address', async () => {
    const lines: string[] = [];
    const n = new ConsoleNotifier((l) => lines.push(l));
    await n.send(recipient, msg);
    expect(n.sent).toHaveLength(1);
    expect(lines.join()).not.toContain('a@example.com');
  });
  it('resend notifier posts JSON with bearer auth and escaped html', async () => {
    const fetchImpl = vi.fn(async () => ({ ok: true, status: 200, text: async () => '' }));
    await new ResendEmailNotifier('key', 'TravelApp <a@b.c>', fetchImpl).send(recipient, msg);
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [
      string,
      { headers: Record<string, string>; body: string },
    ];
    expect(url).toBe('https://api.resend.com/emails');
    expect(init.headers.Authorization).toBe('Bearer key');
    const body = JSON.parse(init.body);
    expect(body.to).toEqual(['a@example.com']);
    expect(body.html).toContain('T &lt;b&gt;');
  });
  it('resend notifier fails loudly on HTTP errors and needs config', async () => {
    const n = new ResendEmailNotifier('key', 'x@y.z', async () => ({
      ok: false,
      status: 422,
      text: async () => '',
    }));
    await expect(n.send(recipient, msg)).rejects.toThrow(/422/);
    expect(() => new ResendEmailNotifier('', 'x@y.z')).toThrow(ProviderNotConfiguredError);
  });
  it('uses the console mock without keys', () => {
    expect(createNotifiers({ EXPO_PUSH: 'off' }).map((n) => n.name)).toEqual(['console']);
    expect(
      createNotifiers({ RESEND_API_KEY: 'k', EMAIL_FROM: 'a@b.c', EXPO_PUSH: 'off' }).map(
        (n) => n.name,
      ),
    ).toEqual(['resend']);
  });
  it('escapes html', () => {
    expect(escapeHtml(`<a href="x">'&'</a>`)).toBe(
      '&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;',
    );
  });
});

describe('checkAlert', () => {
  const alert: AlertRecord = {
    id: 'a1',
    origin: 'GYD',
    destination: 'TBS',
    departFrom: '2027-02-01',
    departTo: '2027-02-10',
    nights: 5,
    maxPriceCents: 10_000,
    currency: 'USD',
    dropPercent: null,
    channels: ['email'],
    lastNotifiedAt: null,
    lastNotifiedPriceCents: null,
    recipient,
  };
  const flights = (price: number | null): FlightProvider => ({
    name: 'fixed',
    cheapestByDay: async () => [],
    cheapestRoundTrip: vi.fn(async (q) =>
      price === null
        ? null
        : {
            provider: 'fixed',
            origin: q.origin,
            destination: q.destination,
            departDate: q.departDate,
            returnDate: q.returnDate,
            pricePerPersonCents: price,
            currency: 'USD',
            airline: null,
            transfers: 0,
            bookingUrl: 'https://example.com',
          },
    ),
  });
  const store = () => {
    const s = {
      checks: [] as Array<number | null>,
      notified: [] as number[],
      deactivated: [] as string[],
      baselinePrice: vi.fn(async () => null),
      recordCheck: vi.fn(async (_id: string, q: { pricePerPersonCents: number } | null) => {
        s.checks.push(q?.pricePerPersonCents ?? null);
      }),
      recordNotified: vi.fn(async (_id: string, p: number) => {
        s.notified.push(p);
      }),
      deactivate: vi.fn(async (id: string) => {
        s.deactivated.push(id);
      }),
    };
    return s satisfies AlertStore;
  };
  const buildMessage = () => msg;

  it('records the price and notifies when the target is hit', async () => {
    const st = store();
    const mail = new ConsoleNotifier(() => undefined);
    const r = await checkAlert(alert, {
      flights: flights(9_000),
      store: st,
      notifiers: [mail],
      buildMessage,
      now,
    });
    expect(r).toMatchObject({ status: 'checked', priceCents: 9_000, dispatch: { sent: true } });
    expect(st.checks).toEqual([9_000]);
    expect(st.notified).toEqual([9_000]);
  });

  it('asks the provider for the whole departure window', async () => {
    const f = flights(20_000);
    await checkAlert(alert, { flights: f, store: store(), notifiers: [], buildMessage, now });
    expect(f.cheapestRoundTrip).toHaveBeenCalledWith(
      expect.objectContaining({ departDate: '2027-02-01', returnDate: '2027-02-06', flexDays: 9 }),
    );
  });

  it('records "no price" checks without notifying', async () => {
    const st = store();
    const r = await checkAlert(alert, {
      flights: flights(null),
      store: st,
      notifiers: [new ConsoleNotifier(() => undefined)],
      buildMessage,
      now,
    });
    expect(r).toMatchObject({ status: 'checked', priceCents: null, dispatch: null });
    expect(st.checks).toEqual([null]);
  });

  it('can record without notifying (first check after creation)', async () => {
    const st = store();
    await checkAlert(alert, {
      flights: flights(9_000),
      store: st,
      notifiers: [new ConsoleNotifier(() => undefined)],
      buildMessage,
      now,
      notify: false,
    });
    expect(st.notified).toEqual([]);
  });

  it('does not mark as notified when every channel failed', async () => {
    const st = store();
    const r = await checkAlert(alert, {
      flights: flights(9_000),
      store: st,
      notifiers: [fake('email', 'mail', true)],
      buildMessage,
      now,
    });
    expect(r).toMatchObject({ dispatch: { sent: false } });
    expect(st.notified).toEqual([]);
  });

  it('deactivates alerts whose window has passed', async () => {
    const st = store();
    const f = flights(1);
    const r = await checkAlert(
      { ...alert, departTo: '2027-01-09' },
      { flights: f, store: st, notifiers: [], buildMessage, now },
    );
    expect(r).toEqual({ status: 'expired' });
    expect(st.deactivated).toEqual(['a1']);
    expect(f.cheapestRoundTrip).not.toHaveBeenCalled();
  });
});

describe('alertInputSchema', () => {
  const ok = {
    origin: 'gyd',
    destination: 'tbs',
    countryCode: 'ge',
    departFrom: '2027-02-01',
    departTo: '2027-02-20',
    nights: '5',
    maxPrice: '120',
    dropPercent: '10',
    channels: 'email',
  };
  it('normalises input', async () => {
    const { alertInputSchema } = await import('./input');
    const r = alertInputSchema.safeParse(ok);
    expect(r.success && r.data).toEqual({
      origin: 'GYD',
      destination: 'TBS',
      countryCode: 'GE',
      departFrom: '2027-02-01',
      departTo: '2027-02-20',
      nights: 5,
      maxPrice: 120,
      dropPercent: 10,
      notifyRise: false,
      channels: ['email'],
    });
    const rise = alertInputSchema.safeParse({ ...ok, notifyRise: 'on' });
    expect(rise.success && rise.data.notifyRise).toBe(true);
    const none = alertInputSchema.safeParse({
      ...ok,
      dropPercent: '',
      countryCode: '',
      channels: ['email', 'telegram'],
    });
    expect(
      none.success && [none.data.dropPercent, none.data.countryCode, none.data.channels],
    ).toEqual([null, undefined, ['email', 'telegram']]);
  });
  it.each([
    [{ destination: 'GYD' }, 'same_route'],
    [{ departTo: '2027-01-20' }, 'window_invalid'],
    [{ departTo: '2027-05-20' }, 'window_too_long'],
    [{ nights: '0' }, 'nights_invalid'],
    [{ maxPrice: '5' }, 'price_invalid'],
    [{ channels: undefined }, 'channels_required'],
    [{ dropPercent: '7' }, 'generic'],
  ])('rejects %o with %s', async (over, code) => {
    const { alertInputSchema } = await import('./input');
    const r = alertInputSchema.safeParse({ ...ok, ...over });
    expect(r.error?.issues.map((i) => i.message)).toContain(code);
  });
  it('checks dates against today', async () => {
    const { checkAlertDates } = await import('./input');
    expect(checkAlertDates({ departTo: '2027-01-01' }, '2027-01-02')).toBe('date_in_past');
    expect(checkAlertDates({ departTo: '2028-06-01' }, '2027-01-02')).toBe('date_too_far');
    expect(checkAlertDates({ departTo: '2027-02-01' }, '2027-01-02')).toBeNull();
  });
});
