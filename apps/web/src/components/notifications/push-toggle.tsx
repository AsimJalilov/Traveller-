'use client';

import { useEffect, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { BellOff, BellRing, Loader2 } from 'lucide-react';
import type { Messages } from '@travelapp/i18n';
import {
  removePushSubscription,
  savePushSubscription,
} from '@/app/[locale]/profile/notification-actions';

type Status = 'checking' | 'unsupported' | 'ios-install' | 'denied' | 'off' | 'on';

function keyToBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const pad = '='.repeat((4 - (base64url.length % 4)) % 4);
  const raw = atob((base64url + pad).replace(/-/g, '+').replace(/_/g, '/'));
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

async function currentSubscription() {
  const reg = await navigator.serviceWorker.getRegistration('/');
  return reg ? reg.pushManager.getSubscription() : null;
}

/** Turns Web Push on/off for this browser. */
export function PushToggle({
  t,
  publicKey,
}: {
  t: Messages['notifications']['push'];
  publicKey: string;
}) {
  const router = useRouter();
  const [status, setStatus] = useState<Status>('checking');
  const [error, setError] = useState(false);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const supported =
        'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
      const ios = /iPad|iPhone|iPod/.test(navigator.userAgent);
      const standalone = window.matchMedia('(display-mode: standalone)').matches;
      let next: Status;
      if (!supported) next = ios && !standalone ? 'ios-install' : 'unsupported';
      else if (Notification.permission === 'denied') next = 'denied';
      else {
        const sub = await currentSubscription();
        next = sub ? 'on' : 'off';
        // Re-save an existing browser subscription in case the server dropped it (idempotent upsert).
        if (sub && Notification.permission === 'granted') {
          const json = sub.toJSON();
          await savePushSubscription({
            endpoint: sub.endpoint,
            p256dh: json.keys?.p256dh ?? '',
            auth: json.keys?.auth ?? '',
          }).catch(() => undefined);
        }
      }
      if (!cancelled) setStatus(next);
    })().catch(() => !cancelled && setStatus('unsupported'));
    return () => {
      cancelled = true;
    };
  }, []);

  const enable = () =>
    startTransition(async () => {
      setError(false);
      try {
        const permission = await Notification.requestPermission();
        if (permission !== 'granted') {
          setStatus(permission === 'denied' ? 'denied' : 'off');
          return;
        }
        const reg = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
        await navigator.serviceWorker.ready;
        const sub =
          (await reg.pushManager.getSubscription()) ??
          (await reg.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: keyToBytes(publicKey),
          }));
        const json = sub.toJSON();
        const r = await savePushSubscription({
          endpoint: sub.endpoint,
          p256dh: json.keys?.p256dh ?? '',
          auth: json.keys?.auth ?? '',
        });
        if (!r.ok) throw new Error('save failed');
        setStatus('on');
        router.refresh();
      } catch {
        setError(true);
      }
    });

  const disable = () =>
    startTransition(async () => {
      setError(false);
      try {
        const sub = await currentSubscription();
        if (sub) {
          await removePushSubscription(sub.endpoint);
          await sub.unsubscribe();
        }
        setStatus('off');
        router.refresh();
      } catch {
        setError(true);
      }
    });

  const note =
    status === 'unsupported'
      ? t.unsupported
      : status === 'ios-install'
        ? t.iosHint
        : status === 'denied'
          ? t.denied
          : null;

  return (
    <div className="flex flex-col items-start gap-1.5 sm:items-end">
      {(status === 'off' || status === 'on') && (
        <button
          type="button"
          onClick={status === 'on' ? disable : enable}
          disabled={pending}
          className={
            status === 'on'
              ? 'inline-flex h-10 items-center gap-1.5 rounded-xl bg-white px-4 text-sm font-semibold ring-1 ring-ink-200 transition hover:bg-ink-50 disabled:opacity-60'
              : 'inline-flex h-10 items-center gap-1.5 rounded-xl bg-brand-600 px-4 text-sm font-semibold text-white transition hover:bg-brand-700 disabled:opacity-60'
          }
        >
          {pending ? (
            <Loader2 aria-hidden className="size-4 animate-spin" />
          ) : status === 'on' ? (
            <BellOff aria-hidden className="size-4" />
          ) : (
            <BellRing aria-hidden className="size-4" />
          )}
          {pending ? t.working : status === 'on' ? t.disable : t.enable}
        </button>
      )}
      {note && <p className="max-w-xs text-sm text-ink-500 sm:text-right">{note}</p>}
      {error && (
        <p role="alert" className="text-sm font-medium text-rose-600">
          {t.error}
        </p>
      )}
    </div>
  );
}
