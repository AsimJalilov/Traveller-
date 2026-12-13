import type { NotificationMessage, Notifier, PushTarget, Recipient } from './notify';

/** Expo push tokens look like `ExponentPushToken[xxxx]` (or `ExpoPushToken[xxxx]`). */
const EXPO_TOKEN = /^Expo(nent)?PushToken\[[A-Za-z0-9_-]{10,200}\]$/;

export function isExpoPushToken(value: string): boolean {
  return EXPO_TOKEN.test(value);
}

/** Phone app devices are stored next to browser subscriptions; the endpoint holds the token. */
export const isExpoTarget = (t: PushTarget) => isExpoPushToken(t.endpoint);

type FetchLike = (
  url: string,
  init: { method: string; headers: Record<string, string>; body: string },
) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;

interface Ticket {
  status: 'ok' | 'error';
  message?: string;
  details?: { error?: string };
}

/**
 * Sends to the mobile app through Expo's push service (which forwards to FCM / APNs).
 * Unregistered devices are reported through onGone so they can be deleted.
 */
export class ExpoPushNotifier implements Notifier {
  readonly channel = 'push' as const;
  readonly name = 'expo';

  constructor(
    private readonly accessToken: string | undefined,
    private readonly onGone: (token: string) => Promise<void> = async () => undefined,
    private readonly fetchImpl: FetchLike = globalThis.fetch as unknown as FetchLike,
    private readonly endpoint = 'https://exp.host/--/api/v2/push/send',
  ) {}

  canReach(r: Recipient) {
    return r.pushSubscriptions.some(isExpoTarget);
  }

  async send(r: Recipient, m: NotificationMessage) {
    const tokens = r.pushSubscriptions.filter(isExpoTarget).map((t) => t.endpoint);
    if (tokens.length === 0) throw new Error('no app device');
    const headers: Record<string, string> = {
      Accept: 'application/json',
      'Content-Type': 'application/json',
    };
    if (this.accessToken) headers.Authorization = `Bearer ${this.accessToken}`;
    const res = await this.fetchImpl(this.endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify(
        tokens.map((to) => ({
          to,
          title: m.subject,
          body: m.text,
          data: { url: m.url },
          sound: 'default',
        })),
      ),
    });
    if (!res.ok) throw new Error(`expo push HTTP ${res.status}`);
    const tickets = ((await res.json()) as { data?: Ticket[] }).data ?? [];
    let delivered = 0;
    for (const [i, ticket] of tickets.entries()) {
      const token = tokens[i];
      if (ticket.status === 'ok') delivered++;
      else if (token && ticket.details?.error === 'DeviceNotRegistered') await this.onGone(token);
    }
    if (delivered === 0) throw new Error(tickets[0]?.message ?? 'expo push rejected');
  }
}
