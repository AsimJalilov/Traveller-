'use client';

import { useState, useTransition } from 'react';
import { Copy, Link2, Share2, Trash2 } from 'lucide-react';
import { INVITE_DEFAULT_TTL_DAYS, INVITE_TTL_DAYS } from '@travelapp/core';
import { format, plural, type Locale } from '@travelapp/i18n';
import { Stepper } from '@/components/stepper';
import {
  createInviteAction,
  revokeInviteAction,
  type InviteActionResult,
} from '@/app/[locale]/expenses/actions';
import type { InviteRow } from '@/lib/expenses';
import {
  Confirm,
  ErrorText,
  Spinner,
  btn,
  copyText,
  useExpenseAction,
  type ExpenseT,
} from './expense-ui';

type Created = Extract<InviteActionResult, { ok: true }>;

/** Owner: create a link + code (shown once), list and revoke active invites. */
export function InvitePanel({
  locale,
  t,
  ledgerId,
  maxUses,
  forParticipant,
  invites,
  onToast,
}: {
  locale: Locale;
  t: ExpenseT;
  ledgerId: string;
  /** Uses allowed by free places (≥ 1 when the panel is shown). */
  maxUses: number;
  forParticipant: { id: string; name: string } | null;
  invites: InviteRow[];
  onToast: (s: string) => void;
}) {
  const [ttl, setTtl] = useState<number>(INVITE_DEFAULT_TTL_DAYS);
  const [uses, setUses] = useState(Math.min(maxUses, 5));
  const [created, setCreated] = useState<Created | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [revoking, setRevoking] = useState<string | null>(null);
  const revoke = useExpenseAction();
  const chip = (on: boolean) =>
    `inline-flex min-h-11 items-center rounded-full px-4 text-sm font-semibold ring-1 ${on ? 'bg-brand-600 text-on-fill ring-brand-600' : 'bg-surface text-ink-700 ring-ink-200 hover:bg-ink-50'}`;

  const create = () =>
    start(async () => {
      setError(null);
      const r = await createInviteAction(locale, ledgerId, {
        ttlDays: ttl,
        maxUses: forParticipant ? 1 : uses,
        participantId: forParticipant?.id ?? null,
      });
      if (r.ok) setCreated(r);
      else setError(r.message);
    });

  const copy = async (text: string) => {
    if (await copyText(text)) onToast(t.invite.copied);
  };

  return (
    <div className="space-y-5">
      <p className="text-sm text-ink-700">
        {forParticipant
          ? format(t.invite.forName, { name: forParticipant.name })
          : t.invite.general}
      </p>
      {!created ? (
        <>
          <fieldset>
            <legend className="text-sm font-semibold text-ink-700">{t.invite.validFor}</legend>
            <div className="mt-1.5 flex flex-wrap gap-2">
              {INVITE_TTL_DAYS.map((d) => (
                <button
                  key={d}
                  type="button"
                  aria-pressed={ttl === d}
                  className={chip(ttl === d)}
                  onClick={() => setTtl(d)}
                >
                  {plural(locale, t.invite.ttl, d)}
                </button>
              ))}
            </div>
          </fieldset>
          {forParticipant ? (
            <p className="text-sm text-ink-500">{t.invite.once}</p>
          ) : (
            <Stepper
              label={t.invite.uses}
              value={uses}
              min={1}
              max={Math.max(1, maxUses)}
              onChange={setUses}
              decreaseLabel={t.invite.usesDecrease}
              increaseLabel={t.invite.usesIncrease}
            />
          )}
          <p className="text-sm text-ink-500">{t.invite.hint}</p>
          <ErrorText text={error} />
          <button
            type="button"
            className={`${btn.primary} w-full`}
            disabled={pending}
            onClick={create}
          >
            <Spinner on={pending} />
            <Link2 aria-hidden className="size-4" />
            {t.invite.create}
          </button>
        </>
      ) : (
        <div className="space-y-4" data-testid="invite-created">
          <div>
            <p className="text-sm font-semibold text-ink-700">{t.invite.link}</p>
            <p
              className="mt-1 rounded-xl bg-ink-50 px-3 py-2 font-mono text-sm break-all"
              data-testid="invite-url"
            >
              {created.url}
            </p>
          </div>
          <div>
            <p className="text-sm font-semibold text-ink-700">{t.invite.code}</p>
            <p
              className="mt-1 font-mono text-2xl font-bold tracking-widest"
              aria-label={format(t.invite.codeA11y, {
                code: created.codeDisplay.split('').join(' '),
              })}
              data-testid="invite-code"
            >
              {created.codeDisplay}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={btn.secondary} onClick={() => copy(created.url)}>
              <Copy aria-hidden className="size-4" /> {t.invite.copyLink}
            </button>
            <button
              type="button"
              className={btn.secondary}
              onClick={() => copy(created.codeDisplay)}
            >
              <Copy aria-hidden className="size-4" /> {t.invite.copyCode}
            </button>
            {typeof navigator !== 'undefined' && 'share' in navigator && (
              <button
                type="button"
                className={btn.secondary}
                onClick={() =>
                  navigator
                    .share({
                      text: format(t.invite.shareMessage, {
                        url: created.url,
                        code: created.codeDisplay,
                      }),
                    })
                    .catch(() => undefined)
                }
              >
                <Share2 aria-hidden className="size-4" /> {t.invite.share}
              </button>
            )}
          </div>
          <p className="text-sm text-ink-500">{t.invite.hint}</p>
        </div>
      )}

      {!forParticipant && (
        <section aria-labelledby="active-invites">
          <h3 id="active-invites" className="text-sm font-bold text-ink-900">
            {t.invite.active}
          </h3>
          {invites.length === 0 ? (
            <p className="mt-1 text-sm text-ink-500">{t.invite.none}</p>
          ) : (
            <ul className="mt-2 divide-y divide-ink-100">
              {invites.map((i) => (
                <li key={i.id} className="flex items-center gap-2 py-2">
                  <span className="min-w-0 flex-1 text-sm">
                    {i.forName && <span className="font-semibold">{i.forName} · </span>}
                    {i.line}
                    {i.statusLabel && <span className="ml-1 text-ink-500">· {i.statusLabel}</span>}
                  </span>
                  {i.status === 'ok' && (
                    <button
                      type="button"
                      className={btn.ghost}
                      onClick={() => setRevoking(i.id)}
                      aria-label={`${t.invite.revoke}: ${i.line}`}
                    >
                      <Trash2 aria-hidden className="size-4" /> {t.invite.revoke}
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
          <ErrorText text={revoke.error} />
          <Confirm
            open={!!revoking}
            onClose={() => setRevoking(null)}
            title={t.invite.revoke}
            text={t.invite.revokeConfirm}
            confirmLabel={t.invite.revoke}
            cancelLabel={t.form.cancel}
            pending={revoke.pending}
            danger
            onConfirm={() =>
              revoking &&
              revoke.run(
                () => revokeInviteAction(locale, ledgerId, revoking),
                undefined,
                () => {
                  setRevoking(null);
                  onToast(t.toast.revoked);
                },
              )
            }
          />
        </section>
      )}
    </div>
  );
}
