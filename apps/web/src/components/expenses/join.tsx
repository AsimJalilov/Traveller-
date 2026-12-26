'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { Users } from 'lucide-react';
import { format, plural, type Locale } from '@travelapp/i18n';
import { acceptInviteAction, previewInviteCodeAction } from '@/app/[locale]/expenses/actions';
import type { InvitePreview } from '@/lib/expenses';
import { ErrorText, Spinner, btn, input, type ExpenseT } from './expense-ui';

const card = 'rounded-[1.75rem] bg-white p-6 shadow-soft ring-1 ring-ink-100 sm:p-8';

/** Preview → "Qoşul" / "İmtina"; shows exactly which name the members will see. */
export function JoinCard({
  locale,
  t,
  preview,
  secret,
  declineHref,
}: {
  locale: Locale;
  t: ExpenseT;
  preview: Extract<InvitePreview, { ok: true }>;
  secret: { token?: string; code?: string };
  declineHref: string;
}) {
  const router = useRouter();
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  if (preview.alreadyMember)
    return (
      <section className={card}>
        <p className="font-semibold">{t.join.already}</p>
        <Link href={preview.ledgerPath} className={`${btn.primary} mt-4`}>
          {t.join.open}
        </Link>
      </section>
    );
  const shownName = preview.linkName ?? preview.myName;
  return (
    <section className={card} aria-labelledby="join-title" data-testid="join-card">
      <h1 id="join-title" className="text-2xl font-extrabold tracking-tight text-balance">
        {format(t.join.title, { owner: preview.ownerName })}
      </h1>
      <p className="mt-3 text-lg font-semibold">{preview.title}</p>
      <p className="text-ink-500">{preview.dates}</p>
      <p className="mt-2 flex items-center gap-2 text-sm text-ink-700">
        <Users aria-hidden className="size-4" />{' '}
        {plural(locale, t.join.members, preview.memberCount)}
      </p>
      {preview.linkName && (
        <p className="mt-4 rounded-xl bg-brand-50 px-3 py-2 text-sm text-brand-900 ring-1 ring-brand-100">
          {format(t.join.linkName, { name: preview.linkName })}
        </p>
      )}
      <p className="mt-4 text-sm text-ink-700">
        {shownName && preview.myName
          ? format(t.join.privacy, { name: shownName })
          : t.join.privacyNoName}
      </p>
      <form
        className="mt-5 space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          start(async () => {
            setError(null);
            const r = await acceptInviteAction(locale, secret, name);
            if (r.ok && r.path) router.push(r.path);
            else if (!r.ok) setError(r.message);
          });
        }}
      >
        {!preview.myName && (
          <label className="block text-sm font-semibold text-ink-700">
            {t.join.yourName}
            <input
              className={input}
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={40}
              required
              autoComplete="nickname"
            />
          </label>
        )}
        <ErrorText text={error} />
        <div className="flex flex-col gap-2 sm:flex-row">
          <button type="submit" className={btn.primary} disabled={pending}>
            <Spinner on={pending} /> {t.join.accept}
          </button>
          <Link href={declineHref} className={btn.secondary}>
            {t.join.decline}
          </Link>
        </div>
      </form>
      <p className="mt-5 text-sm text-ink-500">{t.noMoney}</p>
    </section>
  );
}

/** "Kodla qoşul": XK4P-9QRT (dash and case optional) → the same preview. */
export function JoinByCode({
  locale,
  t,
  declineHref,
}: {
  locale: Locale;
  t: ExpenseT;
  declineHref: string;
}) {
  const [code, setCode] = useState('');
  const [preview, setPreview] = useState<Extract<InvitePreview, { ok: true }> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  if (preview)
    return (
      <JoinCard
        locale={locale}
        t={t}
        preview={preview}
        secret={{ code }}
        declineHref={declineHref}
      />
    );
  return (
    <section className={card} aria-labelledby="code-title">
      <h1 id="code-title" className="text-2xl font-extrabold tracking-tight">
        {t.join.codeTitle}
      </h1>
      <form
        className="mt-5 space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          start(async () => {
            setError(null);
            const r = await previewInviteCodeAction(locale, code);
            if (r.ok) setPreview(r);
            else setError(r.message);
          });
        }}
      >
        <label className="block text-sm font-semibold text-ink-700">
          {t.join.codeLabel}
          <input
            className={`${input} font-mono text-xl tracking-widest uppercase`}
            value={code}
            onChange={(e) => setCode(e.target.value)}
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            maxLength={12}
            aria-describedby="code-hint"
            required
          />
        </label>
        <p id="code-hint" className="text-sm text-ink-500">
          {t.join.codeHint}
        </p>
        <ErrorText text={error} />
        <button type="submit" className={btn.primary} disabled={pending}>
          <Spinner on={pending} /> {t.join.codeSubmit}
        </button>
      </form>
    </section>
  );
}
