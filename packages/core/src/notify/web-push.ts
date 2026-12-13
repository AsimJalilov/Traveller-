// web-push v4 ships no types; packages that compile this file need the declaration too.
// eslint-disable-next-line @typescript-eslint/triple-slash-reference
/// <reference path="../types/web-push.d.ts" />
import { generateRequestDetails } from 'web-push';
import { isExpoTarget } from './expo-push';
import type { NotificationMessage, Notifier, PushTarget, Recipient } from './notify';

type FetchLike = (
  url: string,
  init: { method: string; headers: Record<string, string>; body: Uint8Array | null },
) => Promise<{ ok: boolean; status: number }>;

export interface VapidDetails {
  /** mailto: or https: contact for the push service. */
  subject: string;
  publicKey: string;
  privateKey: string;
}

/** What the service worker receives (public/sw.js). Keep small: push payloads are limited to ~4 KB. */
export interface PushPayload {
  title: string;
  body: string;
  url: string;
}

/**
 * Standard Web Push (RFC 8030 + VAPID). Works with Chrome (delivered via FCM), Firefox, Edge and
 * Safari. Expired subscriptions (404/410) are reported through onGone so they can be deleted.
 */
export class WebPushNotifier implements Notifier {
  readonly channel = 'push' as const;
  readonly name = 'webpush';

  constructor(
    private readonly vapid: VapidDetails,
    private readonly onGone: (endpoint: string) => Promise<void> = async () => undefined,
    private readonly fetchImpl: FetchLike = globalThis.fetch as unknown as FetchLike,
  ) {}

  canReach(r: Recipient) {
    return r.pushSubscriptions.some((t) => !isExpoTarget(t));
  }

  async send(r: Recipient, m: NotificationMessage) {
    const payload: PushPayload = { title: m.subject, body: m.text, url: m.url };
    let delivered = 0;
    const errors: string[] = [];
    for (const sub of r.pushSubscriptions.filter((t) => !isExpoTarget(t))) {
      try {
        if (await this.sendOne(sub, payload)) delivered++;
      } catch (e) {
        errors.push(e instanceof Error ? e.message : String(e));
      }
    }
    if (delivered === 0) throw new Error(errors[0] ?? 'no active push subscription');
  }

  /** true = accepted by the push service; false = subscription gone (removed). */
  async sendOne(sub: PushTarget, payload: PushPayload): Promise<boolean> {
    const req = generateRequestDetails(
      { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
      JSON.stringify(payload),
      { vapidDetails: this.vapid, TTL: 24 * 3600, urgency: 'normal' },
    );
    const headers = Object.fromEntries(Object.entries(req.headers).map(([k, v]) => [k, String(v)]));
    const res = await this.fetchImpl(req.endpoint, { method: req.method, headers, body: req.body });
    if (res.status === 404 || res.status === 410) {
      await this.onGone(sub.endpoint);
      return false;
    }
    if (!res.ok) throw new Error(`push service HTTP ${res.status}`);
    return true;
  }
}

/** Only push services' https endpoints are accepted when a browser registers a subscription. */
export function isValidPushEndpoint(endpoint: string): boolean {
  try {
    const u = new URL(endpoint);
    return u.protocol === 'https:' && endpoint.length <= 2000;
  } catch {
    return false;
  }
}
