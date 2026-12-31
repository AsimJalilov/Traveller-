import az from './messages/az.json';
import en from './messages/en.json';
import ru from './messages/ru.json';
import tr from './messages/tr.json';
import { DEFAULT_LOCALE, isLocale, type Locale } from './locales';

export * from './locales';
export * from './format';
export * from './names';

export type Messages = typeof az;
export const messages: Record<Locale, Messages> = { az, en, ru, tr };

export function getMessages(locale: string | undefined | null): Messages {
  return messages[isLocale(locale) ? locale : DEFAULT_LOCALE];
}
export * from './alert-message';
export * from './trip-message';
export * from './guide-message';
export * from './buy-advice';
export * from './expense-message';
export * from './passport-message';
export * from './discount-code-message';
export * from './holiday-message';
export * from './travel-tip-message';
export * from './flight-message';
