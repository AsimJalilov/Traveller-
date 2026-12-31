import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Linking, ScrollView, TextInput, View } from 'react-native';
import { Text } from '@/themed-text';
import {
  ApiError,
  VISA_FILTERS,
  errorMessageKey,
  nearestCalendarNights,
  type SearchQuery,
  type SearchResult,
  type TripResult,
} from '@/api-core';
import { useI18n } from '@/i18n';
import { format, formatDate, formatMoney, isoDayFromToday, plural } from '@/i18n-core';
import { useSession } from '@/session';
import { colors } from '@/theme';
import { DateField } from '@/date-field';
import { Button, Card, Chip, Disclosure, MoreButton, Notice, VisaBadge, styles } from '@/ui';
import { TransitBadge } from '@/transit-ui';

const FLEX = [0, 1, 2, 3];
const TRAVELERS = [1, 2, 3, 4];

function TripCard({
  trip,
  travelers,
  currency,
  origin,
}: {
  trip: TripResult;
  travelers: number;
  currency: string;
  /** Departure airport of the search (fare calendar link). */
  origin: string;
}) {
  const { t, locale } = useI18n();
  const router = useRouter();
  const session = useSession();
  const r = t.search.results;
  const money = (c: number) => formatMoney(locale, c, currency);
  return (
    <Card style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Text style={{ fontSize: 28 }} accessibilityElementsHidden importantForAccessibility="no">
          {trip.flag}
        </Text>
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 17, fontWeight: '600', color: colors.text }}>{trip.name}</Text>
          <Text style={styles.muted}>
            {`${formatDate(locale, trip.departDate)} – ${formatDate(locale, trip.returnDate)} · ${plural(locale, r.nights, trip.nights)}`}
          </Text>
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <Text style={{ fontSize: 20, fontWeight: '700', color: colors.text }}>
            {money(trip.totalCents)}
          </Text>
          {travelers > 1 ? (
            <Text style={{ color: colors.muted, fontSize: 12 }}>
              {format(r.perPerson, { amount: money(trip.perPersonCents) })}
            </Text>
          ) : null}
        </View>
      </View>
      <VisaBadge type={trip.visaType} />
      <View style={{ gap: 8 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <Text style={styles.muted}>
            {`${r.flight} · ${trip.transfers === 0 ? r.direct : plural(locale, r.transfers, trip.transfers)}`}
          </Text>
          <Text style={{ color: colors.text, fontWeight: '600' }}>
            {money(trip.flightTotalCents)}
          </Text>
        </View>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <Text style={styles.muted}>{r.hotel}</Text>
          <Text style={{ color: colors.text, fontWeight: '600' }}>
            {money(trip.hotelTotalCents)}
          </Text>
        </View>
      </View>
      {trip.transit?.verdict && trip.transit.chip ? (
        <TransitBadge verdict={trip.transit.verdict} label={trip.transit.chip} compact />
      ) : null}
      {trip.exceedsMaxStay && trip.maxStayDays ? (
        <Notice text={format(r.exceedsMaxStay, { days: trip.maxStayDays })} />
      ) : null}
      {/* One action; the rest sit in the "…" sheet (HIG). */}
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
        <View style={{ flex: 1 }}>
          <Button label={r.bookFlight} onPress={() => void Linking.openURL(trip.flightUrl)} />
        </View>
        <MoreButton
          label={format(t.common.moreActionsFor, { name: trip.name })}
          actions={[
            { label: r.bookHotel, onPress: () => void Linking.openURL(trip.hotelUrl) },
            {
              label: t.calendar.otherDates,
              onPress: () =>
                router.push({
                  pathname: '/calendar',
                  params: {
                    origin,
                    destination: trip.destinationCode,
                    month: trip.departDate.slice(0, 7),
                    nights: String(nearestCalendarNights(trip.nights)),
                    ...(nearestCalendarNights(trip.nights) !== trip.nights
                      ? { asked: String(trip.nights) }
                      : {}),
                  },
                }),
            },
            ...(trip.transit
              ? [
                  {
                    label: t.transit.menu,
                    onPress: () =>
                      router.push({
                        pathname: '/transit',
                        params: {
                          passport: session.passport,
                          from: origin,
                          to: trip.transit?.to ?? '',
                          via: (trip.transit?.airports ?? []).join(','),
                        },
                      }),
                  },
                ]
              : []),
            ...(trip.slug
              ? [
                  {
                    label: r.countryPage,
                    onPress: () =>
                      router.push({
                        pathname: '/country/[slug]',
                        params: { slug: trip.slug ?? '' },
                      }),
                  },
                ]
              : []),
          ]}
        />
      </View>
      <Text
        style={{ color: colors.muted, fontSize: 12 }}
      >{`${r.sponsored} · ${t.mobile.search.openPartner}`}</Text>
    </Card>
  );
}

export default function SearchTab() {
  const { t, locale } = useI18n();
  const session = useSession();
  const ts = t.search;
  const [q, setQ] = useState<SearchQuery>({
    origin: session.me?.homeAirport ?? 'GYD',
    departDate: isoDayFromToday(30),
    returnDate: isoDayFromToday(35),
    flexDays: '0',
    budget: '',
    travelers: '1',
    visa: 'easy',
  });
  const [result, setResult] = useState<SearchResult | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof SearchQuery, v: string) => setQ({ ...q, [k]: v });
  // "Seçimlər" summary: the values in use, so nothing hidden is a surprise.
  const optionsSummary = [
    plural(locale, ts.form.travelersCount, Number(q.travelers) || 1),
    q.flexDays === '0' ? ts.form.flexExact : plural(locale, ts.form.flexShort, Number(q.flexDays)),
    t.map.filters[q.visa as keyof typeof t.map.filters],
  ].join(' · ');

  // "See more" from weekend trips opens this tab with that weekend's dates filled in.
  const prefill = useLocalSearchParams<{
    origin?: string;
    departDate?: string;
    returnDate?: string;
    travelers?: string;
  }>();
  useEffect(() => {
    const iso = /^\d{4}-\d{2}-\d{2}$/;
    if (!prefill.departDate || !iso.test(prefill.departDate)) return;
    if (!prefill.returnDate || !iso.test(prefill.returnDate)) return;
    const { origin, departDate, returnDate, travelers } = prefill;
    setResult(null);
    setQ((prev) => ({
      ...prev,
      origin: origin && /^[A-Z]{3}$/.test(origin) ? origin : prev.origin,
      departDate,
      returnDate,
      flexDays: '0',
      travelers: travelers && /^[1-9]$/.test(travelers) ? travelers : prev.travelers,
    }));
  }, [prefill.origin, prefill.departDate, prefill.returnDate, prefill.travelers]);

  const err = (field: string) => {
    const code = errors[field];
    if (!code) return null;
    return (
      <Text style={{ color: colors.danger, marginTop: 4 }}>
        {(ts.errors as Record<string, string>)[code] ?? ts.errors.generic}
      </Text>
    );
  };

  const submit = async () => {
    setBusy(true);
    setErrors({});
    setFormError(null);
    try {
      setResult(await session.more.search(q, locale, session.passport));
    } catch (e) {
      if (e instanceof ApiError && e.errors) setErrors(e.errors);
      else setFormError(t.mobile.common[errorMessageKey(e) ?? 'networkError']);
    } finally {
      setBusy(false);
    }
  };

  if (result) {
    const within = result.options.filter((o) => o.withinBudget);
    const over = result.options.filter((o) => !o.withinBudget);
    return (
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ padding: 16, gap: 12 }}
      >
        <Button label={t.mobile.search.newSearch} kind="plain" onPress={() => setResult(null)} />
        {result.isMock ? <Notice text={ts.results.mockNotice} /> : null}
        {result.partial ? <Notice text={ts.results.partial} /> : null}
        {within.length ? (
          <View style={{ gap: 2 }}>
            <Text style={styles.h1} accessibilityRole="header">
              {plural(locale, ts.results.within, within.length)}
            </Text>
            {within.length > 1 ? (
              <Text style={styles.muted}>{ts.results.sortedCheapest}</Text>
            ) : null}
          </View>
        ) : (
          <Card style={{ gap: 6 }}>
            <Text style={{ fontWeight: '700', color: colors.text }}>
              {format(ts.results.none, {
                budget: formatMoney(locale, result.budgetCents, result.currency),
              })}
            </Text>
            <Text style={styles.muted}>
              {result.options.length ? ts.results.noneHint : ts.results.noData}
            </Text>
          </Card>
        )}
        {within.map((o) => (
          <TripCard
            key={o.destinationCode}
            trip={o}
            travelers={result.travelers}
            currency={result.currency}
            origin={q.origin}
          />
        ))}
        {over.length ? (
          <Text style={[styles.label, { marginTop: 8 }]} accessibilityRole="header">
            {ts.results.overTitle}
          </Text>
        ) : null}
        {over.map((o) => (
          <TripCard
            key={o.destinationCode}
            trip={o}
            travelers={result.travelers}
            currency={result.currency}
            origin={q.origin}
          />
        ))}
        <Text style={{ color: colors.muted, fontSize: 12 }}>{ts.results.priceNote}</Text>
      </ScrollView>
    );
  }

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={{ padding: 16, gap: 14 }}
      keyboardShouldPersistTaps="handled"
    >
      <Text style={styles.muted}>{ts.subtitle}</Text>
      <Card style={{ gap: 16 }}>
        <View>
          <Text style={styles.label}>{ts.form.origin}</Text>
          <TextInput
            value={q.origin}
            onChangeText={(v) => set('origin', v.toUpperCase())}
            style={styles.input}
            autoCapitalize="characters"
            maxLength={3}
            accessibilityLabel={ts.form.origin}
            accessibilityHint={ts.form.originHint}
          />
          {err('origin')}
        </View>
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <View style={{ flex: 1 }}>
            <DateField
              label={ts.form.depart}
              value={q.departDate}
              onChange={(v) => set('departDate', v)}
              hint={t.mobile.alerts.datesHint}
            />
            {err('departDate')}
          </View>
          <View style={{ flex: 1 }}>
            <DateField
              label={ts.form.return}
              value={q.returnDate}
              onChange={(v) => set('returnDate', v)}
              hint={t.mobile.alerts.datesHint}
            />
            {err('returnDate')}
          </View>
        </View>
        <View>
          <Text style={styles.label}>{`${ts.form.budget} (${session.me?.currency ?? 'AZN'})`}</Text>
          <TextInput
            value={q.budget}
            onChangeText={(v) => set('budget', v.replace(/[^\d]/g, ''))}
            style={styles.input}
            keyboardType="number-pad"
            accessibilityLabel={ts.form.budget}
            accessibilityHint={ts.form.budgetHint}
          />
          <Text style={[styles.muted, { fontSize: 13, marginTop: 4 }]}>{ts.form.budgetHint}</Text>
          {err('budget')}
        </View>
        <Disclosure standalone title={t.common.options} subtitle={optionsSummary}>
          <View>
            <Text style={styles.label}>{ts.form.flex}</Text>
            <Text style={[styles.muted, { fontSize: 13, marginBottom: 8 }]}>
              {ts.form.flexHint}
            </Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {FLEX.map((n) => (
                <Chip
                  key={n}
                  label={n === 0 ? ts.form.flexExact : plural(locale, ts.form.flexShort, n)}
                  selected={q.flexDays === String(n)}
                  onPress={() => set('flexDays', String(n))}
                />
              ))}
            </View>
          </View>
          <View>
            <Text style={styles.label}>{ts.form.travelers}</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {TRAVELERS.map((n) => (
                <Chip
                  key={n}
                  label={plural(locale, ts.form.travelersCount, n)}
                  selected={q.travelers === String(n)}
                  onPress={() => set('travelers', String(n))}
                />
              ))}
            </View>
          </View>
          <View>
            <Text style={styles.label}>{ts.form.visa}</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {VISA_FILTERS.map((f) => (
                <Chip
                  key={f}
                  label={t.map.filters[f]}
                  selected={q.visa === f}
                  onPress={() => setQ({ ...q, visa: f })}
                />
              ))}
            </View>
          </View>
        </Disclosure>
        {formError ? <Notice text={formError} tone="error" /> : null}
        <Button
          label={busy ? ts.form.searching : ts.form.submit}
          onPress={() => void submit()}
          busy={busy}
        />
      </Card>
    </ScrollView>
  );
}
