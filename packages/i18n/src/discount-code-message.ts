import { format, plural } from './format';
import { getMessages } from './index';
import type { Locale } from './locales';

/**
 * Endirim kodları: notices to the poster (approved, rejected, hidden, claimed, expiring). They
 * name the brand (public text), the category and the percent — never the code itself.
 */
export type DiscountCodeNoticeInput =
  | { kind: 'approved' | 'expiring'; brand: string; category: string; percent: number; url: string }
  | { kind: 'rejected' | 'hidden'; brand: string; reason: string; url: string }
  | { kind: 'claimed'; count: number; url: string };

/** Reason words for a stored `statusReason` ("auto", "admin:<reason>", "admin:suspended"). */
export function discountReasonText(locale: Locale, statusReason: string | null): string {
  const t = getMessages(locale).discountCodes;
  if (statusReason === 'auto') return t.status.autoHidden;
  const key = statusReason?.startsWith('admin:') ? statusReason.slice(6) : (statusReason ?? '');
  if (key === 'suspended') return t.status.suspendedNote;
  return (t.rejectReason as Record<string, string>)[key] ?? t.rejectReason.other;
}

export function discountCategoryName(locale: Locale, category: string): string {
  const c = getMessages(locale).discountCodes.categories as Record<string, string>;
  return c[category] ?? category;
}

export function buildDiscountCodeNotice(locale: Locale, i: DiscountCodeNoticeInput) {
  const n = getMessages(locale).discountCodes.notify;
  let text: string;
  switch (i.kind) {
    case 'approved':
    case 'expiring':
      text = format(n[i.kind], {
        brand: i.brand,
        category: discountCategoryName(locale, i.category),
        percent: i.percent,
      });
      break;
    case 'rejected':
    case 'hidden':
      text = format(n[i.kind], { brand: i.brand, reason: i.reason });
      break;
    case 'claimed':
      text = plural(locale, n.claimed, i.count);
  }
  return { subject: text, text: n.footer, url: i.url, linkLabel: n.link };
}
