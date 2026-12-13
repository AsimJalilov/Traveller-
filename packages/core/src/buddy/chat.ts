import { z } from 'zod';

export const MAX_CHAT_MESSAGE = 2000;

export const chatMessageSchema = z.object({
  body: z.string().trim().min(1, 'empty').max(MAX_CHAT_MESSAGE, 'tooLong'),
});

export type ChatRisk = 'money' | 'documents' | 'offPlatform';

/**
 * Common scam patterns in travel-companion chats, in az/en/ru/tr. A match doesn't block the
 * message: both people see a safety tip next to it.
 */
const RISK_PATTERNS: Record<ChatRisk, RegExp> = {
  money:
    /(?<![\p{L}\p{N}])(iban|swift|western\s*union|moneygram|paypal|crypto|usdt|bitcoin|gift\s*card|deposit|prepay(ment)?|pul\s*(k[öo]ç[üu]r|g[öo]nd[əe]r)|[əe]vv?[əe]lc[əe]d[əe]n\s*[öo]d[əe]|kart(ın)?\s*n[öo]mr|перев(од|еди)|предоплат|номер\s*карты|para\s*(g[öo]nder|yat[ıi]r)|kart\s*numara|kapora)/iu,
  documents:
    /(?<![\p{L}\p{N}])(passport\s*(photo|scan|copy|number|details)|send\s*(me\s*)?your\s*passport|pasport(un)?\s*(şəkl|skan|surət|nömr)|(фото|скан|данные|номер|копи[юяи])\s*паспорт|паспорт\p{L}*\s*(номер|фото|скан|данные|копи)|pasaport(unun)?\s*(foto|tarama|numara))/iu,
  offPlatform:
    /(wa\.me\/|t\.me\/|bit\.ly\/|tinyurl\.com\/|https?:\/\/(?!([a-z0-9-]+\.)?(gov|europa)\.))/iu,
};

export function chatRisks(text: string): ChatRisk[] {
  return (Object.keys(RISK_PATTERNS) as ChatRisk[]).filter((k) => RISK_PATTERNS[k].test(text));
}

/** The chat is open while the request is accepted and neither side is blocked or suspended. */
export function canChat(i: {
  viewerId: string;
  ownerId: string;
  requesterId: string;
  status: 'pending' | 'accepted' | 'declined' | 'cancelled';
  blocked: boolean;
  suspended: boolean;
}): 'open' | 'readOnly' | 'none' {
  if (i.viewerId !== i.ownerId && i.viewerId !== i.requesterId) return 'none';
  if (i.status === 'pending' || i.status === 'declined') return 'none';
  if (i.status === 'cancelled' || i.blocked || i.suspended) return 'readOnly';
  return 'open';
}
