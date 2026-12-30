'use client';

import { useActionState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2, SendHorizonal } from 'lucide-react';
import type { Messages } from '@travelapp/i18n';
import { sendChatAction, type ChatFormState } from '@/app/[locale]/buddy/chat-actions';

const POLL_MS = 8000;

/** Message box; also keeps the conversation fresh while the page is visible. */
export function ChatComposer({
  locale,
  requestId,
  t,
}: {
  locale: string;
  requestId: string;
  t: Messages['buddy'];
}) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [state, action, pending] = useActionState<ChatFormState, FormData>(sendChatAction, null);

  useEffect(() => {
    if (state?.sentAt) {
      formRef.current?.reset();
      router.refresh();
    }
  }, [state?.sentAt, router]);

  useEffect(() => {
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible') router.refresh();
    }, POLL_MS);
    return () => window.clearInterval(id);
  }, [router]);

  const code = state?.errors?.body ?? state?.errors?._form;
  const error = code
    ? ((t.errors as Record<string, unknown>)[code] as string | undefined)
    : undefined;

  return (
    <form
      ref={formRef}
      action={action}
      className="sticky bottom-0 border-t border-ink-100 bg-surface/95 p-3 backdrop-blur sm:rounded-b-2xl"
    >
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="requestId" value={requestId} />
      {error && (
        <p role="alert" className="mb-2 text-sm text-rose-700">
          {error}
        </p>
      )}
      <div className="flex items-end gap-2">
        <label className="sr-only" htmlFor="chat-body">
          {t.chat.label}
        </label>
        <textarea
          id="chat-body"
          name="body"
          rows={2}
          maxLength={2000}
          required
          placeholder={t.chat.placeholder}
          onKeyDown={(e) => {
            // Enter sends, Shift+Enter makes a new line.
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              formRef.current?.requestSubmit();
            }
          }}
          className="min-h-11 flex-1 resize-none rounded-xl border-0 bg-ink-50 px-3 py-2.5 text-sm ring-1 ring-ink-200 focus:ring-2 focus:ring-brand-500"
        />
        <button
          disabled={pending}
          aria-label={t.chat.send}
          className="grid size-11 shrink-0 place-items-center rounded-xl bg-brand-600 text-on-fill hover:bg-brand-700 disabled:opacity-60"
        >
          {pending ? (
            <Loader2 className="size-5 animate-spin" aria-hidden />
          ) : (
            <SendHorizonal className="size-5" aria-hidden />
          )}
        </button>
      </div>
    </form>
  );
}

/** Scrolls the message list to the newest message on load and when messages arrive. */
export function ScrollToEnd({ count }: { count: number }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.scrollIntoView({ block: 'end' });
  }, [count]);
  return <div ref={ref} aria-hidden />;
}
