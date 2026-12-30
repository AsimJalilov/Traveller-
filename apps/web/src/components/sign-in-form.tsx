'use client';

import { useActionState, useState } from 'react';
import { ArrowRight, Loader2, Mail, MailCheck, Smartphone } from 'lucide-react';
import { format, type Messages } from '@travelapp/i18n';
import type { AuthMethods } from '@/lib/auth/methods';
import { createSupabaseBrowserClient } from '@/lib/auth/supabase-browser';
import { devSignIn } from '@/app/[locale]/sign-in/actions';

type T = Messages['auth'];
type Status = { kind: 'idle' } | { kind: 'loading' } | { kind: 'error'; key: keyof T };

const inputCls =
  'mt-1.5 block w-full rounded-control border-0 bg-ink-50 px-4 py-3.5 text-base ring-1 ring-ink-200 transition placeholder:text-ink-500 focus:bg-surface focus:ring-2 focus:ring-brand-500 focus:outline-none';
const primaryBtn =
  'flex min-h-[3.125rem] w-full items-center justify-center gap-2 rounded-control bg-tint px-5 text-headline text-on-fill transition hover:bg-tint-pressed disabled:opacity-60';

export function SignInForm({
  t,
  methods,
  next,
  initialError,
}: {
  t: T;
  methods: AuthMethods;
  next: string;
  initialError?: keyof T;
}) {
  const [tab, setTab] = useState<'email' | 'phone'>('email');
  const showTabs = methods.email && methods.phone;

  return (
    <div className="space-y-5">
      {initialError && <ErrorText>{t[initialError]}</ErrorText>}

      {methods.google && <GoogleButton t={t} next={next} />}
      {methods.google && (methods.email || methods.phone) && (
        <div className="flex items-center gap-3 text-xs font-medium tracking-wide text-ink-500 uppercase">
          <span className="h-px flex-1 bg-ink-200" />
          {t.or}
          <span className="h-px flex-1 bg-ink-200" />
        </div>
      )}

      {showTabs && (
        <div
          role="tablist"
          className="grid grid-cols-2 rounded-2xl bg-ink-100 p-1 text-sm font-semibold"
        >
          {(['email', 'phone'] as const).map((k) => (
            <button
              key={k}
              role="tab"
              type="button"
              aria-selected={tab === k}
              onClick={() => setTab(k)}
              className="flex items-center justify-center gap-2 rounded-xl py-2.5 text-ink-500 transition aria-selected:bg-surface aria-selected:text-ink-900 aria-selected:shadow-soft"
            >
              {k === 'email' ? <Mail className="size-4" /> : <Smartphone className="size-4" />}
              {k === 'email' ? t.tabEmail : t.tabPhone}
            </button>
          ))}
        </div>
      )}

      {methods.mode === 'dev' ? (
        <DevForm t={t} next={next} password={!!methods.testPassword} />
      ) : tab === 'email' && methods.email ? (
        <EmailForm t={t} next={next} />
      ) : methods.phone ? (
        <PhoneForm t={t} next={next} />
      ) : null}

      <p className="text-center text-xs leading-relaxed text-ink-500">{t.privacy}</p>
    </div>
  );
}

function callbackUrl(next: string) {
  return `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}`;
}

function GoogleButton({ t, next }: { t: T; next: string }) {
  const [loading, setLoading] = useState(false);
  return (
    <button
      type="button"
      disabled={loading}
      onClick={async () => {
        setLoading(true);
        await createSupabaseBrowserClient().auth.signInWithOAuth({
          provider: 'google',
          options: { redirectTo: callbackUrl(next) },
        });
      }}
      className="flex min-h-[3.125rem] w-full items-center justify-center gap-3 rounded-control bg-surface px-5 font-semibold ring-1 ring-ink-200 transition hover:bg-ink-50 disabled:opacity-60"
    >
      <svg viewBox="0 0 48 48" className="size-5" aria-hidden>
        <path
          fill="#FFC107"
          d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"
        />
        <path
          fill="#FF3D00"
          d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"
        />
        <path
          fill="#4CAF50"
          d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"
        />
        <path
          fill="#1976D2"
          d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"
        />
      </svg>
      {t.google}
    </button>
  );
}

function EmailForm({ t, next }: { t: T; next: string }) {
  const [status, setStatus] = useState<Status>({ kind: 'idle' });
  const [sentTo, setSentTo] = useState<string | null>(null);

  if (sentTo) {
    return (
      <div className="rounded-2xl bg-emerald-50 p-6 text-center ring-1 ring-emerald-200">
        <MailCheck className="mx-auto size-10 text-emerald-600" aria-hidden />
        <h2 className="mt-3 font-semibold text-emerald-900">{t.linkSentTitle}</h2>
        <p className="mt-1 text-sm text-emerald-800">{format(t.linkSent, { email: sentTo })}</p>
        <button
          type="button"
          onClick={() => setSentTo(null)}
          className="mt-4 text-sm font-semibold text-emerald-700 underline-offset-4 hover:underline"
        >
          {t.useAnother}
        </button>
      </div>
    );
  }

  return (
    <form
      className="space-y-4"
      onSubmit={async (e) => {
        e.preventDefault();
        const email = String(new FormData(e.currentTarget).get('email') ?? '').trim();
        setStatus({ kind: 'loading' });
        const { error } = await createSupabaseBrowserClient().auth.signInWithOtp({
          email,
          options: { emailRedirectTo: callbackUrl(next) },
        });
        if (error)
          return setStatus({
            kind: 'error',
            key: error.status === 400 ? 'invalidEmail' : 'genericError',
          });
        setStatus({ kind: 'idle' });
        setSentTo(email);
      }}
    >
      <label className="block text-sm font-medium text-ink-700">
        {t.emailLabel}
        <input
          name="email"
          type="email"
          required
          autoComplete="email"
          placeholder={t.emailPlaceholder}
          className={inputCls}
        />
      </label>
      {status.kind === 'error' && <ErrorText>{t[status.key]}</ErrorText>}
      <button type="submit" disabled={status.kind === 'loading'} className={primaryBtn}>
        {status.kind === 'loading' ? (
          <Loader2 className="size-5 animate-spin" />
        ) : (
          <ArrowRight className="size-5" />
        )}
        {t.sendLink}
      </button>
    </form>
  );
}

function PhoneForm({ t, next }: { t: T; next: string }) {
  const [status, setStatus] = useState<Status>({ kind: 'idle' });
  const [phone, setPhone] = useState<string | null>(null);

  return (
    <form
      className="space-y-4"
      onSubmit={async (e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        const supabase = createSupabaseBrowserClient();
        setStatus({ kind: 'loading' });
        if (!phone) {
          const value = String(data.get('phone') ?? '').replace(/[\s-]/g, '');
          const { error } = await supabase.auth.signInWithOtp({ phone: value });
          if (error) return setStatus({ kind: 'error', key: 'genericError' });
          setPhone(value);
          return setStatus({ kind: 'idle' });
        }
        const { error } = await supabase.auth.verifyOtp({
          phone,
          token: String(data.get('code') ?? ''),
          type: 'sms',
        });
        if (error) return setStatus({ kind: 'error', key: 'genericError' });
        window.location.assign(next);
      }}
    >
      {!phone ? (
        <label className="block text-sm font-medium text-ink-700">
          {t.phoneLabel}
          <input
            name="phone"
            type="tel"
            required
            autoComplete="tel"
            placeholder={t.phonePlaceholder}
            className={inputCls}
          />
        </label>
      ) : (
        <label className="block text-sm font-medium text-ink-700">
          {t.codeLabel}
          <input
            name="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            required
            maxLength={6}
            className={`${inputCls} text-center text-2xl tracking-[0.5em]`}
          />
        </label>
      )}
      {status.kind === 'error' && <ErrorText>{t[status.key]}</ErrorText>}
      <button type="submit" disabled={status.kind === 'loading'} className={primaryBtn}>
        {status.kind === 'loading' && <Loader2 className="size-5 animate-spin" />}
        {phone ? t.verify : t.sendCode}
      </button>
    </form>
  );
}

function DevForm({ t, next, password }: { t: T; next: string; password: boolean }) {
  const [state, action, pending] = useActionState(devSignIn, null);
  return (
    <form action={action} className="space-y-4">
      <p className="rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-800 ring-1 ring-amber-200">
        {password ? t.testSiteNotice : t.devNotice}
      </p>
      <input type="hidden" name="next" value={next} />
      <label className="block text-sm font-medium text-ink-700">
        {t.emailLabel}
        <input
          name="email"
          type="email"
          required
          defaultValue={state?.email}
          placeholder={t.emailPlaceholder}
          className={inputCls}
        />
      </label>
      {password && (
        <label className="block text-sm font-medium text-ink-700">
          {t.testPasswordLabel}
          <input
            name="password"
            type="password"
            required
            autoComplete="current-password"
            className={inputCls}
          />
        </label>
      )}
      {state?.error && <ErrorText>{t[state.error as keyof T]}</ErrorText>}
      <button type="submit" disabled={pending} className={primaryBtn}>
        {pending && <Loader2 className="size-5 animate-spin" />}
        {t.devSignIn}
      </button>
    </form>
  );
}

function ErrorText({ children }: { children: React.ReactNode }) {
  return (
    <p
      role="alert"
      className="rounded-2xl bg-rose-50 px-4 py-3 text-sm text-rose-700 ring-1 ring-rose-200"
    >
      {children}
    </p>
  );
}
