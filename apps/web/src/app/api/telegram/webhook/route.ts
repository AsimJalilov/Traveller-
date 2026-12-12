import { timingSafeEqual } from 'node:crypto';
import { NextResponse, type NextRequest } from 'next/server';
import { TelegramClient, handleTelegramUpdate, type TelegramUpdate } from '@travelapp/core/notify';
import { PrismaTelegramLinkStore, getPrisma } from '@travelapp/db';
import { botTexts } from '@travelapp/i18n';

export const dynamic = 'force-dynamic';

function sameSecret(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/**
 * Telegram webhook (production alternative to the worker's long polling).
 * Register it with setWebhook(url, secret_token=TELEGRAM_WEBHOOK_SECRET) and set TELEGRAM_UPDATES=webhook.
 */
export async function POST(request: NextRequest) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
  if (!token || !secret) return new NextResponse('Not found', { status: 404 });
  const given = request.headers.get('x-telegram-bot-api-secret-token') ?? '';
  if (!sameSecret(given, secret)) return new NextResponse('Forbidden', { status: 403 });

  let update: TelegramUpdate;
  try {
    update = (await request.json()) as TelegramUpdate;
  } catch {
    return new NextResponse('Bad request', { status: 400 });
  }
  try {
    await handleTelegramUpdate(update, {
      client: new TelegramClient(token),
      store: new PrismaTelegramLinkStore(getPrisma()),
      texts: botTexts,
    });
  } catch (error) {
    // Answer 200 anyway so Telegram does not retry the same update forever.
    console.error(
      '[telegram] webhook update failed:',
      error instanceof Error ? error.message : error,
    );
  }
  return NextResponse.json({ ok: true });
}
