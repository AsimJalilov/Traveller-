import type { VisaType } from '@travelapp/core';
import { format, getMessages, plural, type Locale } from '@travelapp/i18n';
import { getInsuranceComparison } from '@/lib/insurance';
import { InsuranceComparison } from './insurance-comparison';
import { insuranceLabels } from './insurance-labels';

/** Loads the comparison on the server (streamed under a Suspense skeleton by the page). */
export async function InsuranceSection({
  locale,
  countryCode,
  startDate,
  endDate,
  travelers,
  visaType,
  currency,
  dateRange,
  stacked,
  pageSize,
  changeDatesHref,
  collapsible,
  className,
}: {
  locale: Locale;
  countryCode: string;
  startDate: string;
  endDate: string;
  travelers: number;
  visaType: VisaType | null;
  currency: string | null | undefined;
  /** Trip page: the trip's formatted dates (country page: "7 günlük səfər üçün"). */
  dateRange?: string;
  stacked?: boolean;
  pageSize?: number;
  changeDatesHref?: string;
  /** Country page: closed row with the cheapest offer's price. */
  collapsible?: boolean;
  className?: string;
}) {
  const l = getMessages(locale).insurance;
  const data = await getInsuranceComparison({
    countryCode,
    startDate,
    endDate,
    travelers,
    visaType,
    preferredCurrency: currency,
    locale,
  });
  const people = plural(locale, l.travelers, travelers);
  const subtitle = dateRange
    ? format(l.forDates, { range: dateRange, travelers: people })
    : format(l.forDays, { days: data.days, travelers: people });
  return (
    <InsuranceComparison
      locale={locale}
      labels={insuranceLabels(l)}
      data={data}
      subtitle={subtitle}
      stacked={stacked}
      pageSize={pageSize}
      changeDatesHref={changeDatesHref}
      collapsible={collapsible}
      className={className}
    />
  );
}
