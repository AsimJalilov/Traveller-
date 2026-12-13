import { CheckCircle2, Mail, MessageCircle, MonitorSmartphone, Send } from 'lucide-react';
import { format, plural, type Locale, type Messages } from '@travelapp/i18n';
import {
  connectTelegram,
  disconnectTelegram,
  sendTestNotification,
} from '@/app/[locale]/profile/notification-actions';
import { PushToggle } from './push-toggle';

export function NotificationsSection({
  t,
  locale,
  status,
  bot,
  pushKey,
  email,
  emailMock,
  notice,
}: {
  t: Messages['notifications'];
  locale: Locale;
  status: { telegram: boolean; pushCount: number };
  bot: string | null;
  pushKey: string | null;
  email: string | null;
  emailMock: boolean;
  notice: string | undefined;
}) {
  const channelName: Record<string, string> = {
    telegram: t.telegram.title,
    push: t.push.title,
    email: t.email.title,
  };
  const testChannel = notice?.startsWith('test-') ? notice.slice(5) : null;
  const noticeText =
    notice === 'telegramOff'
      ? t.telegram.disconnected
      : testChannel && testChannel !== 'failed'
        ? format(t.test.sent, { channel: channelName[testChannel] ?? testChannel })
        : null;

  return (
    <section
      id="notifications"
      aria-labelledby="notifications-title"
      className="mt-6 scroll-mt-20 rounded-[1.75rem] bg-white p-6 shadow-soft ring-1 ring-ink-100 sm:p-8"
    >
      <h2 id="notifications-title" className="text-lg font-semibold">
        {t.title}
      </h2>
      <p className="mt-1 text-sm text-ink-500">{t.subtitle}</p>

      {noticeText && (
        <p
          role="status"
          className="mt-4 flex items-center gap-2 rounded-xl bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800 ring-1 ring-emerald-200"
        >
          <CheckCircle2 aria-hidden className="size-4" />
          {noticeText}
        </p>
      )}
      {testChannel === 'failed' && (
        <p
          role="alert"
          className="mt-4 rounded-xl bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700 ring-1 ring-rose-200"
        >
          {t.test.failed}
        </p>
      )}

      <ul className="mt-5 divide-y divide-ink-100">
        <Row
          icon={<MessageCircle className="size-5" />}
          title={t.telegram.title}
          state={!bot ? t.notConfigured : status.telegram ? t.connected : t.notConnected}
          on={status.telegram}
          hint={bot && !status.telegram ? t.telegram.hint : null}
        >
          {bot &&
            (status.telegram ? (
              <form action={disconnectTelegram}>
                <input type="hidden" name="locale" value={locale} />
                <button
                  type="submit"
                  className="inline-flex h-10 items-center rounded-xl bg-white px-4 text-sm font-semibold ring-1 ring-ink-200 transition hover:bg-ink-50"
                >
                  {t.telegram.disconnect}
                </button>
              </form>
            ) : (
              <form action={connectTelegram}>
                <input type="hidden" name="locale" value={locale} />
                <button
                  type="submit"
                  className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#1a74a8] px-4 text-sm font-semibold text-white transition hover:brightness-95"
                >
                  <Send aria-hidden className="size-4" />
                  {t.telegram.connect}
                </button>
              </form>
            ))}
        </Row>
        <Row
          icon={<MonitorSmartphone className="size-5" />}
          title={t.push.title}
          state={
            !pushKey
              ? t.notConfigured
              : status.pushCount > 0
                ? plural(locale, t.push.devices, status.pushCount)
                : t.notConnected
          }
          on={status.pushCount > 0}
          hint={null}
        >
          {pushKey && <PushToggle t={t.push} publicKey={pushKey} />}
        </Row>
        <Row
          icon={<Mail className="size-5" />}
          title={t.email.title}
          state={email ?? t.email.none}
          on={!!email}
          hint={email && emailMock ? t.email.mock : null}
        />
      </ul>

      <div className="mt-5 flex flex-col gap-3 border-t border-ink-100 pt-5 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-ink-500">{t.order}</p>
        <form action={sendTestNotification}>
          <input type="hidden" name="locale" value={locale} />
          <button
            type="submit"
            className="inline-flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl bg-ink-900 px-4 text-sm font-semibold text-white transition hover:bg-ink-700"
          >
            {t.test.button}
          </button>
        </form>
      </div>
    </section>
  );
}

function Row({
  icon,
  title,
  state,
  on,
  hint,
  children,
}: {
  icon: React.ReactNode;
  title: string;
  state: string;
  on: boolean;
  hint: string | null;
  children?: React.ReactNode;
}) {
  return (
    <li className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex min-w-0 items-start gap-3">
        <span aria-hidden className={`mt-0.5 ${on ? 'text-emerald-600' : 'text-ink-500'}`}>
          {icon}
        </span>
        <div className="min-w-0">
          <p className="font-semibold">{title}</p>
          <p className={`truncate text-sm ${on ? 'text-emerald-700' : 'text-ink-500'}`}>{state}</p>
          {hint && <p className="mt-1 max-w-md text-xs text-ink-500">{hint}</p>}
        </div>
      </div>
      {children}
    </li>
  );
}
