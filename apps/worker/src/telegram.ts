import {
  handleTelegramUpdate,
  type TelegramClient,
  type TelegramLinkStore,
  type TelegramUpdate,
} from '@travelapp/core/notify';
import { botTexts } from '@travelapp/i18n';

/** Handles a batch of updates; returns the next getUpdates offset. One bad update never blocks the rest. */
export async function processUpdates(
  updates: TelegramUpdate[],
  offset: number,
  deps: {
    client: Pick<TelegramClient, 'sendMessage'>;
    store: TelegramLinkStore;
    log?: (l: string) => void;
  },
): Promise<number> {
  let next = offset;
  for (const u of updates) {
    next = Math.max(next, u.update_id + 1);
    try {
      const r = await handleTelegramUpdate(u, {
        client: deps.client,
        store: deps.store,
        texts: botTexts,
      });
      if (r !== 'help' && r !== 'ignored')
        (deps.log ?? console.log)(`[telegram] update ${u.update_id}: ${r}`);
    } catch (error) {
      (deps.log ?? console.error)(
        `[telegram] update ${u.update_id} failed: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }
  return next;
}

/**
 * Long polling (getUpdates) — the default, works locally without a public URL.
 * In production you can use the webhook route (/api/telegram/webhook) instead: set TELEGRAM_UPDATES=webhook.
 */
export async function pollTelegram(
  client: TelegramClient,
  store: TelegramLinkStore,
  signal: AbortSignal,
  log: (l: string) => void = console.log,
) {
  let offset = 0;
  await client
    .deleteWebhook()
    .catch((e: unknown) => log(`[telegram] deleteWebhook failed: ${String(e)}`));
  log('[telegram] polling for updates');
  while (!signal.aborted) {
    try {
      const updates = await client.getUpdates(offset, 25, signal);
      offset = await processUpdates(updates, offset, { client, store, log });
    } catch (error) {
      if (signal.aborted) break;
      log(
        `[telegram] getUpdates failed: ${error instanceof Error ? error.message : String(error)}`,
      );
      await new Promise((r) => setTimeout(r, 5_000));
    }
  }
}
