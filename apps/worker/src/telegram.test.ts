import { describe, expect, it, vi } from 'vitest';
import type { TelegramLinkStore, TelegramUpdate } from '@travelapp/core/notify';
import { processUpdates } from './telegram';

const store: TelegramLinkStore = {
  consumeLinkToken: async (t) => (t === 'good' ? { userId: 'u1', locale: 'en' } : null),
  linkChat: vi.fn(async () => undefined),
  unlinkChat: async () => null,
  localeForChat: async () => null,
};
const upd = (id: number, text: string): TelegramUpdate => ({
  update_id: id,
  message: {
    message_id: id,
    text,
    chat: { id: 5, type: 'private' },
    from: { language_code: 'ru' },
  },
});

describe('processUpdates', () => {
  it('links accounts, replies in the right language and advances the offset', async () => {
    const sendMessage = vi.fn(async () => true);
    const next = await processUpdates([upd(10, '/start good'), upd(11, '/start bad')], 0, {
      client: { sendMessage },
      store,
      log: () => undefined,
    });
    expect(next).toBe(12);
    expect(store.linkChat).toHaveBeenCalledWith('u1', '5');
    expect(sendMessage.mock.calls[0]).toEqual([
      '5',
      expect.stringContaining('connected to your TravelApp'),
    ]);
    expect(sendMessage.mock.calls[1]).toEqual([
      '5',
      expect.stringContaining('Ссылка недействительна'),
    ]);
  });

  it('keeps going when one update fails', async () => {
    const sendMessage = vi.fn(async () => {
      throw new Error('blocked');
    });
    const lines: string[] = [];
    const next = await processUpdates([upd(3, 'hi'), upd(4, 'hi')], 0, {
      client: { sendMessage },
      store,
      log: (l) => lines.push(l),
    });
    expect(next).toBe(5);
    expect(lines).toHaveLength(2);
  });
});
