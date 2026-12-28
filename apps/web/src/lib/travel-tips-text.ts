import { BODY_MAX_WORDS, BODY_MIN_WORDS, type TipFieldError } from '@travelapp/core';
import { format, type Messages } from '@travelapp/i18n';

type TipsT = Messages['tips'];

/** Words for one field error of the tip form (client and server safe). */
export function tipFieldErrorText(t: TipsT, e: TipFieldError, countryName: string): string {
  if (e.code === 'off_topic') {
    const r = e.reason && e.reason !== 'travel' ? e.reason : 'not_travel';
    return format(t.topic[r], { country: countryName });
  }
  if (e.code === 'bodyTooShort')
    return format(t.errors.bodyTooShort, {
      count: e.words ?? 0,
      need: BODY_MIN_WORDS - (e.words ?? 0),
    });
  if (e.code === 'bodyTooLong')
    return format(t.errors.bodyTooLong, {
      count: e.words ?? 0,
      over: (e.words ?? 0) - BODY_MAX_WORDS,
    });
  if (e.code === 'noLinks') return format(t.errors.noLinks, { match: e.match ?? '' });
  const map = t.errors as Record<string, string>;
  return map[e.code] ?? t.errors.actionError;
}

const CODE_KEYS: Record<string, keyof TipsT['errors']> = {
  rate_limited: 'rateLimited',
  daily_limit: 'dailyLimit',
  phone_required: 'phoneRequired',
  name_required: 'nameRequired',
  terms_required: 'termsRequired',
  suspended: 'suspended',
  own_tip: 'ownTip',
  already_reported: 'alreadyReported',
  not_found: 'gone',
  tip_hidden: 'tipHidden',
  published_limit: 'publishedLimit',
  network: 'network',
};

/** Words for a request-level error code. */
export function tipCodeText(t: TipsT, code: string | undefined | null): string {
  const k = code ? CODE_KEYS[code] : undefined;
  return k ? t.errors[k] : t.errors.actionError;
}
