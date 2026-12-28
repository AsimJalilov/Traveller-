import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Alert as NativeAlert,
  Linking,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  ApiError,
  TRIP_NOTES_MAX,
  TRIP_PRICE_DAYS,
  errorMessageKey,
  type TripDetail,
  type TripSwitches,
} from '@/api-core';
import { AirportCardView, takeAirportsChanged } from '@/airport-card';
import { useI18n } from '@/i18n';
import { InsuranceSection, ToursSection } from '@/insurance-section';
import { format, isoDayFromToday, plural } from '@/i18n-core';
import { ExpensesEntry } from '@/ledger-screen';
import { OfflinePackCard } from '@/offline-ui';
import { TripPassportCard } from '@/passport-ui';
import { useSession } from '@/session';
import { colors } from '@/theme';
import { countdownColors } from '@/trip-status';
import { BuyAdviceErrorCard, BuyAdviceNoChannel, BuyAdvicePanel } from '@/buy-advice';
import {
  Button,
  Card,
  Chip,
  ErrorState,
  Loading,
  Notice,
  SignInPrompt,
  Toggle,
  VisaBadge,
  styles,
} from '@/ui';

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Card style={{ gap: 10 }}>
      <Text
        accessibilityRole="header"
        style={{ fontSize: 17, fontWeight: '700', color: colors.text }}
      >
        {title}
      </Text>
      {children}
    </Card>
  );
}

export default function TripScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, locale } = useI18n();
  const session = useSession();
  const router = useRouter();
  const tr = t.trips;
  const [trip, setTrip] = useState<TripDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const [notes, setNotes] = useState('');
  const [notesState, setNotesState] = useState<'idle' | 'busy' | 'saved' | 'error'>('idle');
  // "Watch off" links to the Reminders card further down the screen.
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const remindersY = useRef(0);

  const load = useCallback(async () => {
    if (!session.me) return;
    setError(null);
    try {
      const d = await session.more.trip(id, locale);
      setTrip(d);
      setChecked(new Set(d.checklist?.checked ?? []));
      setNotes(d.notes ?? '');
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) setNotFound(true);
      else setError(t.mobile.common[errorMessageKey(e) ?? 'networkError']);
    }
  }, [session.more, session.me, id, locale, t]);

  useEffect(() => {
    void load();
  }, [load]);

  // A saved offline pack is refreshed silently when the screen opens (at most every 15 min).
  const packSaved = session.packs.some((p) => p.tripId === id);
  const refreshPack = session.offlinePacks.refresh;
  useEffect(() => {
    if (session.me && packSaved) void refreshPack(id, 'open');
  }, [session.me, packSaved, refreshPack, id]);
  // Back from the airports screen after a save: reload the cards (and the offline pack).
  useFocusEffect(
    useCallback(() => {
      if (takeAirportsChanged(id)) {
        void load();
        if (packSaved) void refreshPack(id, 'edit');
      }
    }, [id, load, packSaved, refreshPack]),
  );
  /** After a successful edit: the pack shows the new state too. */
  const edited = () => {
    if (packSaved) void refreshPack(id, 'edit');
  };

  // Offline (no session from the server): this trip's saved pack instead of "sign in".
  useEffect(() => {
    if (session.offline && !session.me && packSaved)
      router.replace({ pathname: '/trips/offline/[id]', params: { id } });
  }, [session.offline, session.me, packSaved, router, id]);

  if (!session.me && session.offline && !packSaved)
    return (
      <View style={{ padding: 16, gap: 12 }}>
        <Card style={{ gap: 12 }}>
          <Text style={styles.muted}>{t.offlinePack.emptyOffline}</Text>
          <Button label={t.offlinePack.backToList} onPress={() => router.replace('/trips')} />
        </Card>
      </View>
    );
  if (!session.me) return <SignInPrompt />;
  if (notFound)
    return (
      <View style={{ padding: 16 }}>
        <Card style={{ gap: 12 }}>
          <Text style={{ fontSize: 17, fontWeight: '700', color: colors.text }}>{tr.notFound}</Text>
          <Text style={styles.muted}>{tr.notFoundText}</Text>
          <Button label={tr.backToList} onPress={() => router.replace('/trips')} />
        </Card>
      </View>
    );
  if (error && !trip) return <ErrorState message={error} onRetry={() => void load()} />;
  if (!trip) return <Loading />;

  const ended = trip.countdown.kind === 'ended';
  // Started trips: the comparison uses the default window (the API refuses past dates).
  const upcoming = trip.startDate >= isoDayFromToday(0);
  const r = tr.reminders;
  const c = countdownColors(trip.countdown.kind);

  /** Optimistic switch: shown at once, reverted when saving fails. */
  const set = async (patch: Partial<TripSwitches>) => {
    const before = trip;
    setTrip({ ...trip, ...patch });
    setSaveError(false);
    try {
      await session.more.updateTrip(trip.id, patch);
      edited();
    } catch {
      setTrip(before);
      setSaveError(true);
    }
  };
  const tick = async (itemId: string, value: boolean) => {
    const before = checked;
    const next = new Set(checked);
    if (value) next.add(itemId);
    else next.delete(itemId);
    setChecked(next);
    try {
      await session.features.tick(itemId, value);
      edited();
    } catch {
      setChecked(before);
      setSaveError(true);
    }
  };
  const saveNotes = async () => {
    setNotesState('busy');
    try {
      await session.more.updateTrip(trip.id, { notes });
      setNotesState('saved');
      edited();
    } catch {
      setNotesState('error');
    }
  };
  const remove = () =>
    NativeAlert.alert(tr.delete, tr.confirmDelete, [
      { text: t.mobile.common.cancel, style: 'cancel' },
      {
        text: tr.delete,
        style: 'destructive',
        onPress: async () => {
          try {
            await session.more.deleteTrip(trip.id);
            await session.offlinePacks.remove(trip.id);
            router.replace('/trips');
          } catch {
            setSaveError(true);
          }
        },
      },
    ]);
  const open = (url: string | null) => url && void Linking.openURL(url);
  const requiredLeft = trip.checklist
    ? trip.checklist.items.filter((i) => i.required && !checked.has(i.id)).length
    : 0;
  const e = trip.estimate;
  const styleName = {
    budget: t.calculator.styleBudget,
    standard: t.calculator.styleStandard,
    comfort: t.calculator.styleComfort,
  }[trip.style];

  return (
    <ScrollView
      ref={scroll}
      contentContainerStyle={{ padding: 16, gap: 14 }}
      keyboardShouldPersistTaps="handled"
    >
      <Stack.Screen options={{ title: trip.name }} />

      {/* 1. Header */}
      <Card style={{ gap: 10 }}>
        <Text style={styles.h1} accessibilityRole="header">{`${trip.flag} ${trip.name}`}</Text>
        <Text style={styles.muted}>
          {`${trip.display.range} · ${trip.display.nights} · ${trip.display.travelers}`}
        </Text>
        <View
          style={[
            styles.badge,
            { backgroundColor: c.bg, paddingHorizontal: 14, paddingVertical: 6 },
          ]}
        >
          <Text style={{ color: c.text, fontSize: 17, fontWeight: '700' }}>
            {trip.display.countdown}
          </Text>
        </View>
        {trip.visa.type ? <VisaBadge type={trip.visa.type} /> : null}
        {!trip.visa.visaFree ? (
          <View style={{ gap: 8, padding: 12, borderRadius: 12, backgroundColor: colors.warnBg }}>
            <Text style={{ color: colors.warnText, lineHeight: 20, fontWeight: '600' }}>
              {trip.visa.type
                ? tr.visaLine[trip.visa.type as keyof typeof tr.visaLine]
                : tr.visaUnknown}
            </Text>
            <Button
              label={tr.visaHelper}
              kind="secondary"
              onPress={() =>
                trip.checklist
                  ? router.push({ pathname: '/visa/[slug]', params: { slug: trip.checklist.slug } })
                  : router.push('/visa')
              }
            />
          </View>
        ) : null}
        {!ended ? <TripPassportCard check={trip.passportCheck} /> : null}
      </Card>

      {/* Offline pack: the thing to do before leaving */}
      <OfflinePackCard tripId={trip.id} ended={ended} />

      {saveError ? <Notice text={r.saveError} tone="error" /> : null}

      {/* 2. Flight & hotel */}
      <Section title={tr.flightHotel}>
        <Text style={{ color: colors.text, fontWeight: '600' }}>{tr.flight}</Text>
        {trip.savedFlightText ? (
          <Text style={styles.muted}>
            {format(tr.savedPrice, { amount: trip.savedFlightText })}
          </Text>
        ) : null}
        {trip.flightUrl ? (
          <Button label={tr.openFlight} onPress={() => open(trip.flightUrl)} />
        ) : (
          <Button
            label={tr.searchFlights}
            kind="secondary"
            onPress={() =>
              router.push({
                pathname: '/search',
                params: {
                  origin: trip.originAirport,
                  departDate: trip.startDate,
                  returnDate: trip.endDate,
                  travelers: String(trip.travelers),
                },
              })
            }
          />
        )}
        {!trip.flightBought && !ended ? (
          !trip.remindPrice ? (
            <Pressable
              accessibilityRole="link"
              accessibilityHint={t.buyAdvice.watchOffLink}
              onPress={() => scroll.current?.scrollTo({ y: remindersY.current, animated: true })}
              style={{ minHeight: 44, justifyContent: 'center', gap: 2 }}
            >
              <Text style={styles.muted}>{t.buyAdvice.watchOff}</Text>
              <Text style={{ color: colors.brand, fontWeight: '700' }}>
                {t.buyAdvice.watchOffLink}
              </Text>
            </Pressable>
          ) : trip.buyAdviceError ? (
            <BuyAdviceErrorCard onRetry={() => void load()} />
          ) : trip.buyAdvice ? (
            <BuyAdvicePanel
              advice={trip.buyAdvice}
              switchSlot={
                <>
                  {!trip.hasChannel ? <BuyAdviceNoChannel /> : null}
                  <Toggle
                    variant="switch"
                    label={t.buyAdvice.notifySwitch}
                    description={t.buyAdvice.notifySwitchHint}
                    value={trip.remindBuyAdvice}
                    onChange={(v) => void set({ remindBuyAdvice: v })}
                  />
                </>
              }
            />
          ) : null
        ) : null}
        {trip.bestTime && !trip.flightBought && !ended ? (
          <Pressable
            accessibilityRole="link"
            onPress={() => {
              const q = trip.bestTime;
              if (q)
                router.push({
                  pathname: '/best-time',
                  params: {
                    to: q.to,
                    from: q.from,
                    nights: String(q.nights),
                    travellers: String(q.travellers),
                    style: q.style,
                  },
                });
            }}
            style={{ minHeight: 44, justifyContent: 'center' }}
          >
            <Text style={{ color: colors.brand, fontWeight: '700' }}>{t.bestTime.entry.trip}</Text>
          </Pressable>
        ) : null}
        <Toggle
          variant="switch"
          label={tr.flightBought}
          value={trip.flightBought}
          onChange={(v) => void set({ flightBought: v })}
        />
        {trip.flightBought ? <Text style={styles.muted}>{tr.priceStopped}</Text> : null}
        <View style={{ height: 1, backgroundColor: colors.border, marginVertical: 4 }} />
        <Text style={{ color: colors.text, fontWeight: '600' }}>{tr.hotel}</Text>
        {trip.savedHotelText ? (
          <Text style={styles.muted}>{format(tr.savedPrice, { amount: trip.savedHotelText })}</Text>
        ) : null}
        {trip.hotelUrl ? (
          <Button label={tr.openHotel} kind="secondary" onPress={() => open(trip.hotelUrl)} />
        ) : null}
        <Toggle
          variant="switch"
          label={tr.hotelBooked}
          value={trip.hotelBooked}
          onChange={(v) => void set({ hotelBooked: v })}
        />
        <Text style={{ color: colors.muted, fontSize: 12 }}>
          {`${t.search.results.sponsored} · ${t.mobile.search.openPartner}`}
        </Text>
      </Section>

      {/* Airports (published cards only; hidden when there is nothing to show or pick) */}
      {trip.airportsError ? (
        <Section title={t.airportGuide.sectionTitle}>
          <Text style={styles.muted}>{t.airportGuide.loadError}</Text>
          <Button label={t.airportGuide.retry} kind="secondary" onPress={() => void load()} />
        </Section>
      ) : trip.airports.length > 0 || trip.transitPickable ? (
        <Section title={t.airportGuide.sectionTitle}>
          {trip.airports.map((a) => (
            <AirportCardView
              key={`${a.role ?? ''}-${a.code}`}
              card={a}
              compact
              liveRoutes="button"
              onMore={() => router.push({ pathname: '/airport/[iata]', params: { iata: a.code } })}
            />
          ))}
          {trip.arrivalChoice || trip.transitPickable || trip.transitAirports.length > 0 ? (
            <Button
              kind="secondary"
              label={
                trip.transitPickable
                  ? t.airportGuide.pickTransit
                  : trip.arrivalChoice
                    ? t.airportGuide.pickArrival
                    : t.airportGuide.change
              }
              onPress={() =>
                router.push({ pathname: '/trips/[id]/airports', params: { id: trip.id } })
              }
            />
          ) : null}
        </Section>
      ) : null}

      {/* 3. Visa */}
      <Section title={tr.visa}>
        {trip.visa.visaFree ? <Text style={styles.muted}>{tr.visaFree}</Text> : null}
        {trip.checklist ? (
          <>
            <Text style={{ color: colors.text, fontWeight: '600' }}>
              {`${trip.checklist.items.filter((i) => checked.has(i.id)).length} / ${trip.checklist.items.length}`}
            </Text>
            {requiredLeft > 0 ? (
              <Text style={styles.muted}>{plural(locale, t.visa.requiredLeft, requiredLeft)}</Text>
            ) : null}
            {trip.checklist.items.map((i) => (
              <Toggle
                key={i.id}
                label={i.required ? `${i.label} *` : i.label}
                description={i.description ?? undefined}
                value={checked.has(i.id)}
                onChange={(v) => void tick(i.id, v)}
              />
            ))}
            <Button
              label={tr.checklistAll}
              kind="secondary"
              onPress={() =>
                trip.checklist &&
                router.push({ pathname: '/visa/[slug]', params: { slug: trip.checklist.slug } })
              }
            />
          </>
        ) : (
          <Text style={styles.muted}>{tr.noChecklist}</Text>
        )}
      </Section>

      {/* 5. Budget */}
      <ExpensesEntry subject={{ kind: 'trip', id: trip.id }} />

      <Section title={`${tr.budget} · ${t.calculator.estimateBadge}`}>
        <Text style={styles.muted}>
          {`${styleName} · ${plural(locale, t.calculator.daysCount, trip.days)} · ${trip.display.travelers}`}
        </Text>
        {trip.budgetSkipped ? (
          <Text style={styles.muted}>{tr.budgetEnded}</Text>
        ) : e ? (
          <View style={{ gap: 4 }}>
            <Text style={styles.muted}>{e.display.totalLabel}</Text>
            <Text style={{ fontSize: 26, fontWeight: '800', color: colors.text }}>
              {e.display.total}
            </Text>
            <Text style={styles.muted}>{e.display.perPerson}</Text>
            {(
              [
                [e.display.flightLabel, e.display.flight ?? t.calculator.noPriceYet],
                [e.display.hotelLabel, e.display.hotel ?? t.calculator.noPriceYet],
                [e.display.dailyLabel, e.display.daily ?? t.calculator.dailyNoData],
              ] as const
            ).map(([k, v]) => (
              <View
                key={k}
                style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}
              >
                <Text style={[styles.muted, { flex: 1 }]}>{k}</Text>
                <Text style={{ color: colors.text, fontWeight: '600' }}>{v}</Text>
              </View>
            ))}
            {!trip.visa.visaFree ? (
              <Text style={{ color: colors.warnText, fontWeight: '600' }}>
                {t.calculator.visaFeeNotIncluded}
              </Text>
            ) : null}
            <Text style={{ color: colors.muted, fontSize: 12 }}>{t.calculator.disclaimer}</Text>
          </View>
        ) : (
          <Notice text={tr.budgetError} />
        )}
      </Section>

      {/* 6. Reminders */}
      <View onLayout={(e) => (remindersY.current = e.nativeEvent.layout.y)}>
        <Section title={r.title}>
          {ended ? (
            <Text style={styles.muted}>{r.ended}</Text>
          ) : (
            <>
              {!trip.hasChannel ? <Notice text={r.noChannel} /> : null}
              <Toggle
                variant="switch"
                label={r.departure}
                description={r.departureHint}
                value={trip.remindDeparture}
                onChange={(v) => void set({ remindDeparture: v })}
              />
              <Toggle
                variant="switch"
                label={r.price}
                description={
                  trip.flightBought
                    ? r.priceOff
                    : format(r.priceHint, { days: trip.priceEveryDays })
                }
                disabled={trip.flightBought}
                value={trip.remindPrice && !trip.flightBought}
                onChange={(v) => void set({ remindPrice: v })}
              />
              {trip.remindPrice && !trip.flightBought ? (
                <View
                  style={{ flexDirection: 'row', gap: 8 }}
                  accessibilityRole="radiogroup"
                  accessibilityLabel={r.priceDays}
                >
                  {TRIP_PRICE_DAYS.map((d) => (
                    <Chip
                      key={d}
                      radio
                      label={plural(locale, r.everyDays, d)}
                      selected={trip.priceEveryDays === d}
                      onPress={() => void set({ priceEveryDays: d })}
                    />
                  ))}
                </View>
              ) : null}
              {trip.checklist ? (
                <Toggle
                  variant="switch"
                  label={r.checklist}
                  description={r.checklistHint}
                  value={trip.remindChecklist}
                  onChange={(v) => void set({ remindChecklist: v })}
                />
              ) : null}
              <Toggle
                variant="switch"
                label={r.hotel}
                description={r.hotelHint}
                value={trip.remindHotel}
                onChange={(v) => void set({ remindHotel: v })}
              />
            </>
          )}
        </Section>
      </View>

      {/* 4. eSIM */}
      <Section title={t.esim.title}>
        {!trip.esim || trip.esim.plans.length === 0 ? (
          <Text style={styles.muted}>{trip.esim ? t.esim.unavailable : tr.esimError}</Text>
        ) : (
          trip.esim.plans.map((p) => (
            <View key={p.id} style={{ gap: 6, paddingVertical: 6 }}>
              <Text style={{ color: colors.text, fontWeight: '700' }}>
                {`${p.dataGb === null ? t.esim.unlimited : format(t.esim.data, { gb: p.dataGb })} · ${plural(locale, t.esim.validity, p.validityDays)}`}
              </Text>
              <Button
                label={`${t.esim.buy} · ${p.price}`}
                kind="secondary"
                onPress={() => open(p.href)}
              />
            </View>
          ))
        )}
      </Section>

      {/* Insurance comparison + tours (below eSIM) */}
      {trip.slug ? (
        <>
          <InsuranceSection
            slug={trip.slug}
            dates={
              upcoming
                ? { start: trip.startDate, end: trip.endDate, travelers: trip.travelers }
                : { travelers: trip.travelers }
            }
            subtitle={
              !upcoming
                ? undefined
                : format(t.insurance.forDates, {
                    range: trip.display.range,
                    travelers: plural(locale, t.insurance.travelers, trip.travelers),
                  })
            }
          />
          <ToursSection slug={trip.slug} />
        </>
      ) : null}

      {/* 7. Notes */}
      <Section title={tr.notes.title}>
        <TextInput
          value={notes}
          onChangeText={(v) => {
            setNotes(v);
            setNotesState('idle');
          }}
          multiline
          maxLength={TRIP_NOTES_MAX}
          style={[styles.input, { minHeight: 110, textAlignVertical: 'top', paddingTop: 12 }]}
          accessibilityLabel={tr.notes.label}
          accessibilityHint={tr.notes.private}
        />
        <Text style={styles.muted}>
          {`🔒 ${tr.notes.private} · ${format(tr.notes.counter, { count: notes.length, max: TRIP_NOTES_MAX })}`}
        </Text>
        {notesState === 'saved' ? (
          <Text style={{ color: colors.success }}>{tr.notes.saved}</Text>
        ) : null}
        {notesState === 'error' ? <Notice text={tr.notes.error} tone="error" /> : null}
        <Button
          label={tr.notes.save}
          busy={notesState === 'busy'}
          onPress={() => void saveNotes()}
        />
      </Section>

      <Button label={tr.delete} kind="danger" onPress={remove} />
    </ScrollView>
  );
}
