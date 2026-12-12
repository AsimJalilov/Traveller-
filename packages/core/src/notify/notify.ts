import { ProviderNotConfiguredError } from '../providers/errors';

export type Channel = 'telegram' | 'push' | 'email';

/** Order in which channels are tried: the first that succeeds wins (others are fallbacks). */
export const CHANNEL_PRIORITY: readonly Channel[] = ['telegram', 'push', 'email'];

export interface NotificationMessage {
  subject: string;
  text: string;
  /** Absolute link to open (alert page). */
  url: string;
  linkLabel: string;
}

export interface Recipient {
  email: string | null;
  telegramChatId: string | null;
  hasPushSubscription: boolean;
}

export interface Notifier {
  readonly channel: Channel;
  readonly name: string;
  /** Can this recipient be reached on this channel? */
  canReach(r: Recipient): boolean;
  send(r: Recipient, m: NotificationMessage): Promise<void>;
}

export interface DispatchResult {
  sent: boolean;
  channel: Channel | null;
  notifier: string | null;
  errors: string[];
}

/**
 * Tries the alert's channels in priority order; falls back to the next one on failure
 * or when the user is not reachable there.
 */
export async function dispatchNotification(
  channels: readonly Channel[],
  recipient: Recipient,
  message: NotificationMessage,
  notifiers: readonly Notifier[],
): Promise<DispatchResult> {
  const errors: string[] = [];
  for (const channel of CHANNEL_PRIORITY) {
    if (!channels.includes(channel)) continue;
    for (const n of notifiers.filter((x) => x.channel === channel)) {
      if (!n.canReach(recipient)) continue;
      try {
        await n.send(recipient, message);
        return { sent: true, channel, notifier: n.name, errors };
      } catch (e) {
        errors.push(`${n.name}: ${e instanceof Error ? e.message : String(e)}`);
      }
    }
  }
  return { sent: false, channel: null, notifier: null, errors };
}

/** Dev/mock notifier: prints the message instead of sending it. Reaches anyone with an email. */
export class ConsoleNotifier implements Notifier {
  readonly channel: Channel = 'email';
  readonly name = 'console';
  readonly sent: Array<{ to: string | null; message: NotificationMessage }> = [];

  constructor(private readonly log: (line: string) => void = console.log) {}

  canReach(r: Recipient) {
    return r.email !== null;
  }

  async send(r: Recipient, m: NotificationMessage) {
    this.sent.push({ to: r.email, message: m });
    // Do not print the address: logs are not a place for personal data.
    this.log(`[notify:console] ${m.subject} — ${m.url}`);
  }
}

type FetchLike = (
  url: string,
  init: { method: string; headers: Record<string, string>; body: string },
) => Promise<{ ok: boolean; status: number; text(): Promise<string> }>;

/** Email via Resend (https://resend.com/docs/api-reference/emails/send-email). */
export class ResendEmailNotifier implements Notifier {
  readonly channel: Channel = 'email';
  readonly name = 'resend';
  static readonly API = 'https://api.resend.com/emails';

  constructor(
    private readonly apiKey: string | undefined = process.env.RESEND_API_KEY,
    private readonly from: string | undefined = process.env.EMAIL_FROM,
    private readonly fetchImpl: FetchLike = globalThis.fetch as unknown as FetchLike,
  ) {
    if (!apiKey) throw new ProviderNotConfiguredError('ResendEmailNotifier', 'RESEND_API_KEY');
    if (!from) throw new ProviderNotConfiguredError('ResendEmailNotifier', 'EMAIL_FROM');
  }

  canReach(r: Recipient) {
    return r.email !== null;
  }

  async send(r: Recipient, m: NotificationMessage) {
    const res = await this.fetchImpl(ResendEmailNotifier.API, {
      method: 'POST',
      headers: { Authorization: `Bearer ${this.apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: this.from,
        to: [r.email],
        subject: m.subject,
        text: `${m.text}\n\n${m.linkLabel}: ${m.url}`,
        html: `<p>${escapeHtml(m.text)}</p><p><a href="${escapeHtml(m.url)}">${escapeHtml(m.linkLabel)}</a></p>`,
      }),
    });
    if (!res.ok) throw new Error(`Resend HTTP ${res.status}`);
  }
}

export function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Real notifiers when configured; the console mock otherwise so dev works without keys. */
export function createNotifiers(env: Record<string, string | undefined> = process.env): Notifier[] {
  const list: Notifier[] = [];
  if (env.RESEND_API_KEY && env.EMAIL_FROM)
    list.push(new ResendEmailNotifier(env.RESEND_API_KEY, env.EMAIL_FROM));
  if (list.length === 0) list.push(new ConsoleNotifier());
  return list;
}
