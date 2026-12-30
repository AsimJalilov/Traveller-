import { CheckCircle2, Mail, MessageCircle, MonitorSmartphone, Send } from 'lucide-react';
import { format, plural, type Locale, type Messages } from '@travelapp/i18n';
import {
  connectTelegram,
  disconnectTelegram,
  sendTestNotification,
} from '@/app/[locale]/profile/notification-actions';
import { Button } from '@/components/ui/button';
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
    <section id="notifications" aria-labelledby="notifications-title" className="scroll-mt-20">
      <h2 id="notifications-title" className="mb-2 px-1 text-title-2 text-label">
        {t.title}
      </h2>

      {noticeText && (
        <p
          role="status"
          className="mb-3 flex items-center gap-2 rounded-control bg-emerald-50 px-4 py-3 text-subhead font-medium text-emerald-800 ring-1 ring-emerald-200"
        >
          <CheckCircle2 aria-hidden className="size-4" />
          {noticeText}
        </p>
      )}
      {testChannel === 'failed' && (
        <p
          role="alert"
          className="mb-3 rounded-control bg-rose-50 px-4 py-3 text-subhead font-medium text-rose-700 ring-1 ring-rose-200"
        >
          {t.test.failed}
        </p>
      )}

      <ul className="divide-y divide-separator overflow-hidden rounded-group bg-surface ring-1 ring-separator">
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
                <Button type="submit" variant="plain">
                  {t.telegram.disconnect}
                </Button>
              </form>
            ) : (
              <form action={connectTelegram}>
                <input type="hidden" name="locale" value={locale} />
                <Button type="submit" variant="tinted">
                  <Send aria-hidden className="size-4" />
                  {t.telegram.connect}
                </Button>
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
        <li className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-footnote text-secondary-label">{t.order}</p>
          <form action={sendTestNotification}>
            <input type="hidden" name="locale" value={locale} />
            <Button type="submit" variant="plain" className="-ml-4 sm:ml-0">
              {t.test.button}
            </Button>
          </form>
        </li>
      </ul>
      <p className="mt-2 px-4 text-footnote text-secondary-label">{t.subtitle}</p>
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
    <li className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex min-w-0 items-start gap-3">
        <span aria-hidden className={`mt-0.5 ${on ? 'text-emerald-700' : 'text-ink-500'}`}>
          {icon}
        </span>
        <div className="min-w-0">
          <p className="text-body text-label">{title}</p>
          <p
            className={`truncate text-subhead ${on ? 'text-emerald-700' : 'text-secondary-label'}`}
          >
            {state}
          </p>
          {hint && <p className="mt-1 max-w-md text-footnote text-secondary-label">{hint}</p>}
        </div>
      </div>
      {children}
    </li>
  );
}
