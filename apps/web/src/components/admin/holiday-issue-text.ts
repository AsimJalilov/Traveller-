import type { HolidayIssue } from '@travelapp/core';
import { format, holidayDayLong, type Locale, type Messages } from '@travelapp/i18n';

/** One validation issue in words; shared by the admin page (server) and the editor (client). */
export function issueText(t: Messages['holidays'], locale: Locale, i: HolidayIssue) {
  const a = t.admin.issue;
  const date = i.date ? holidayDayLong(locale, i.date) : '';
  switch (i.code) {
    case 'span_gap':
      return format(a.span_gap, { date });
    case 'dates_wrong_year':
      return format(a.dates_wrong_year, { date });
    case 'names_missing':
      return `${a.names_missing}${i.locales?.length ? ` (${i.locales.join(', ')})` : ''}`;
    default:
      return a[i.code];
  }
}
