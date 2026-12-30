import { ArrowRightLeft, BriefcaseBusiness, PartyPopper, Sofa } from 'lucide-react';
import { tryRestSpan, type HolidayDayType } from '@travelapp/core';
import {
  format,
  formatDate,
  holidayDayLong,
  holidayRange,
  type Locale,
  type Messages,
} from '@travelapp/i18n';

const STYLE: Record<HolidayDayType, string> = {
  holiday: 'bg-brand-600 text-on-fill',
  transferred: 'bg-brand-100 text-brand-900',
  weekend: 'bg-ink-50 text-ink-700 ring-1 ring-inset ring-ink-100',
};

const ICON: Record<HolidayDayType, typeof PartyPopper> = {
  holiday: PartyPopper,
  transferred: ArrowRightLeft,
  weekend: Sofa,
};

export const dayWord = (t: Messages['holidays'], type: HolidayDayType) =>
  type === 'holiday' ? t.dayHoliday : type === 'transferred' ? t.dayTransferred : t.dayWeekend;

const utc = (d: string) => new Date(`${d}T12:00:00Z`);

export interface StripPeriod {
  holidayDates: string[];
  transferredRestDates: string[];
  workingSaturdays: string[];
}

/** One cell per rest day (≤ 14), icon + word per type; scrolls sideways inside itself only. */
export function HolidayDayStrip({
  t,
  locale,
  period,
}: {
  t: Messages['holidays'];
  locale: Locale;
  period: StripPeriod;
}) {
  const span = tryRestSpan(period);
  if (!span) return null;
  return (
    <div>
      <ol
        aria-label={format(t.stripLabel, { range: holidayRange(locale, span.start, span.end) })}
        className="flex snap-x gap-1.5 overflow-x-auto pb-1"
      >
        {span.days.map((d) => {
          const Icon = ICON[d.type];
          const word = dayWord(t, d.type);
          return (
            <li
              key={d.date}
              aria-label={`${holidayDayLong(locale, d.date)}, ${word.toLowerCase()}`}
              className={`flex min-h-16 w-14 shrink-0 snap-start flex-col items-center justify-center rounded-xl px-0.5 py-1 text-center ${STYLE[d.type]}`}
            >
              <span aria-hidden className="text-[11px] leading-none font-medium opacity-90">
                {formatDate(locale, utc(d.date), { weekday: 'short', timeZone: 'UTC' })}
              </span>
              <span aria-hidden className="text-base leading-tight font-bold">
                {utc(d.date).getUTCDate()}
              </span>
              <span
                aria-hidden
                className="flex flex-col items-center gap-0.5 text-[10px] leading-[1.1] break-words"
              >
                <Icon className="size-3 shrink-0" />
                <span className="w-full">{word}</span>
              </span>
            </li>
          );
        })}
      </ol>
      {period.workingSaturdays.length > 0 && (
        <p className="mt-2 flex items-start gap-1.5 text-sm text-ink-700">
          <BriefcaseBusiness aria-hidden className="mt-0.5 size-4 shrink-0" />
          {format(t.workingSaturday, {
            dates: period.workingSaturdays.map((d) => holidayDayLong(locale, d)).join(', '),
          })}
        </p>
      )}
    </div>
  );
}

/** Legend, once per page. */
export function HolidayLegend({ t }: { t: Messages['holidays'] }) {
  const types: HolidayDayType[] = ['holiday', 'transferred', 'weekend'];
  return (
    <div>
      <ul
        aria-label={t.legendTitle}
        className="flex flex-wrap gap-x-4 gap-y-2 text-sm text-ink-700"
      >
        {types.map((type) => {
          const Icon = ICON[type];
          return (
            <li key={type} className="flex items-center gap-1.5">
              <span
                aria-hidden
                className={`inline-flex size-6 items-center justify-center rounded-md ${STYLE[type]}`}
              >
                <Icon className="size-3.5" />
              </span>
              {dayWord(t, type)}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
