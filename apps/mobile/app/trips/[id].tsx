import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
  Alert as NativeAlert,
  Linking,
  Modal,
  Pressable,
  ScrollView,
  TextInput,
  View,
} from 'react-native';
import { Text } from '@/themed-text';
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
import { AppIcon, type IonName, type SfName } from '@/app-icon';
import { ExpensesRow } from '@/ledger-screen';
import { takeFlightsChanged } from '@/flights-api';
import { takeTransitChanged } from '@/transit-api';
import { takePlanChanged } from '@/plan-api';
import { OfflinePackCard } from '@/offline-ui';
import { TripPassportCard } from '@/passport-ui';
import { useSession } from '@/session';
import { colors, semantic, textStyle } from '@/theme';
import { countdownColors } from '@/trip-status';
import { BuyAdviceErrorCard, BuyAdviceNoChannel, BuyAdvicePanel } from '@/buy-advice';
import {
  Button,
  Card,
  Chip,
  Disclosure,
  ErrorState,
  ListRow,
  ListSection,
  Loading,
  MoreButton,
  Notice,
  SignInPrompt,
  Toggle,
  VisaBadge,
  styles,
} from '@/ui';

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
  // "Xatırlatmalar" sheet (from the "…" menu and the price-watch line).
  const [remindersOpen, setRemindersOpen] = useState(false);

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
      if (takeFlightsChanged(id)) void load();
      if (takeTransitChanged(id)) void load();
      // Back from the plan screen after a change: the row count and the offline pack.
      if (takePlanChanged(id)) {
        void load();
        if (packSaved) void refreshPack(id, 'edit');
      }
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

  const pp = tr.prep;
  const icon = (sf: SfName, ion: IonName) => (
    <AppIcon sf={sf} ion={ion} size={17} color={semantic.tint} />
  );
  const status = (done: boolean, text: string) => `${done ? '✓' : '○'} ${text}`;
  const pc = trip.passportCheck;
  const passportProblem = !!pc && ['fails', 'ends_during_trip', 'expired'].includes(pc.status);
  const passportText = !pc
    ? null
    : pc.status === 'ok'
      ? status(true, pp.passportOk)
      : pc.status === 'tight'
        ? status(false, pp.passportTight)
        : pc.status === 'no_rule'
          ? status(false, pp.passportNoRule)
          : pc.status === 'no_expiry'
            ? status(false, pp.passportNoDate)
            : status(false, pp.passportProblem);
  const requiredTotal = trip.checklist ? trip.checklist.items.filter((i) => i.required).length : 0;
  const visaValue = trip.checklist
    ? status(
        requiredLeft === 0,
        format(t.visa.progress, { done: requiredTotal - requiredLeft, total: requiredTotal }),
      )
    : trip.visa.type
      ? status(trip.visa.visaFree, t.visaType[trip.visa.type])
      : undefined;
  const searchFlights = () =>
    router.push({
      pathname: '/search',
      params: {
        origin: trip.originAirport,
        departDate: trip.startDate,
        returnDate: trip.endDate,
        travelers: String(trip.travelers),
      },
    });
  const openChecklist = () =>
    trip.checklist
      ? router.push({ pathname: '/visa/[slug]', params: { slug: trip.checklist.slug } })
      : router.push('/visa');
  // The one primary action: the first unfinished step.
  const next = ended
    ? null
    : !trip.flightBought
      ? trip.flightUrl
        ? { label: tr.openFlight, onPress: () => open(trip.flightUrl) }
        : { label: tr.searchFlights, onPress: searchFlights }
      : !trip.hotelBooked && trip.hotelUrl
        ? { label: tr.openHotel, onPress: () => open(trip.hotelUrl) }
        : trip.checklist && requiredLeft > 0
          ? { label: pp.visaDocs, onPress: openChecklist }
          : null;
  const cheapestEsim = trip.esim?.plans[0]?.price;
  const showAirports = trip.airportsError || trip.airports.length > 0 || trip.transitPickable;
  const packEntry = session.packs.find((p) => p.tripId === trip.id);

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={{ padding: 16, gap: 22 }}
      keyboardShouldPersistTaps="handled"
    >
      <Stack.Screen
        options={{
          title: trip.name,
          headerRight: () => (
            <MoreButton
              label={tr.actions}
              actions={[
                { label: r.title, onPress: () => setRemindersOpen(true) },
                { label: tr.delete, onPress: remove, destructive: true },
              ]}
            />
          ),
        }}
      />

      {/* Header: where, when, how long until */}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Text style={{ fontSize: 44 }} accessibilityElementsHidden importantForAccessibility="no">
          {trip.flag}
        </Text>
        <View style={{ flex: 1, gap: 6 }}>
          <Text style={[textStyle.body, { color: semantic.secondaryLabel }]}>
            {`${trip.display.range} · ${trip.display.nights} · ${trip.display.travelers}`}
          </Text>
          <View style={[styles.badge, { backgroundColor: c.bg, alignSelf: 'flex-start' }]}>
            <Text style={[styles.badgeText, { color: c.text }]}>{trip.display.countdown}</Text>
          </View>
        </View>
      </View>

      {next ? <Button label={next.label} kind="filled" onPress={next.onPress} /> : null}
      {saveError ? <Notice text={r.saveError} tone="error" /> : null}

      {/* Hazırlıq: four rows, each opens in place */}
      <ListSection title={pp.title}>
        <Disclosure
          title={tr.flight}
          icon={icon('airplane', 'airplane-outline')}
          value={status(
            trip.flightBought,
            trip.flightBought ? tr.flightBought : tr.flightNotBought,
          )}
        >
          <Toggle
            variant="switch"
            label={tr.flightBought}
            description={trip.flightBought ? tr.priceStopped : undefined}
            value={trip.flightBought}
            onChange={(v) => void set({ flightBought: v })}
          />
          {trip.savedFlightText ? (
            <Text style={styles.muted}>
              {format(tr.savedPrice, { amount: trip.savedFlightText })}
            </Text>
          ) : null}
          {trip.flightUrl ? (
            <Button label={tr.openFlight} kind="tinted" onPress={() => open(trip.flightUrl)} />
          ) : (
            <Button label={tr.searchFlights} kind="tinted" onPress={searchFlights} />
          )}
          {!trip.flightBought && !ended ? (
            !trip.remindPrice ? (
              <Pressable
                accessibilityRole="button"
                accessibilityHint={t.buyAdvice.watchOffLink}
                onPress={() => setRemindersOpen(true)}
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
              <Text style={{ color: colors.brand, fontWeight: '700' }}>
                {t.bestTime.entry.trip}
              </Text>
            </Pressable>
          ) : null}
          <Text style={[textStyle.footnote, { color: semantic.secondaryLabel }]}>
            {`${t.search.results.sponsored} · ${t.mobile.search.openPartner}`}
          </Text>
        </Disclosure>
        {trip.transit ? (
          <ListRow
            title={t.transit.trip.row}
            icon={icon('arrow.triangle.swap', 'swap-horizontal-outline')}
            subtitle={format(t.transit.trip.via, { airports: trip.transit.airports.join(', ') })}
            value={
              trip.transit.verdict === 'ok' ? t.transit.trip.ok : (trip.transit.chip ?? undefined)
            }
            onPress={() =>
              router.push({ pathname: '/trips/[id]/transit', params: { id: trip.id } })
            }
          />
        ) : null}
        {trip.flightAlerts?.enabled ? (
          <ListRow
            title={t.flightAlerts.rowTitle}
            icon={icon('airplane.departure', 'time-outline')}
            value={trip.flightAlerts.headline}
            onPress={() =>
              router.push({ pathname: '/trips/[id]/flights', params: { id: trip.id } })
            }
          />
        ) : null}
        <Disclosure
          title={tr.hotel}
          icon={icon('bed.double', 'bed-outline')}
          value={status(trip.hotelBooked, trip.hotelBooked ? tr.hotelBooked : tr.hotelNotBooked)}
        >
          <Toggle
            variant="switch"
            label={tr.hotelBooked}
            value={trip.hotelBooked}
            onChange={(v) => void set({ hotelBooked: v })}
          />
          {trip.savedHotelText ? (
            <Text style={styles.muted}>
              {format(tr.savedPrice, { amount: trip.savedHotelText })}
            </Text>
          ) : null}
          {trip.hotelUrl ? (
            <Button label={tr.openHotel} kind="tinted" onPress={() => open(trip.hotelUrl)} />
          ) : null}
        </Disclosure>
        <Disclosure
          title={pp.visa}
          icon={icon('doc.text', 'document-text-outline')}
          subtitle={
            trip.visa.visaFree
              ? undefined
              : trip.visa.type
                ? tr.visaLine[trip.visa.type as keyof typeof tr.visaLine]
                : tr.visaUnknown
          }
          value={visaValue}
        >
          {trip.visa.type ? <VisaBadge type={trip.visa.type} /> : null}
          {trip.visa.visaFree ? <Text style={styles.muted}>{tr.visaFree}</Text> : null}
          {trip.checklist ? (
            <>
              {requiredLeft > 0 ? (
                <Text style={styles.muted}>
                  {plural(locale, t.visa.requiredLeft, requiredLeft)}
                </Text>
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
              <Button label={tr.checklistAll} kind="plain" onPress={openChecklist} />
            </>
          ) : (
            <>
              <Text style={styles.muted}>{tr.noChecklist}</Text>
              <Button label={tr.visaHelper} kind="plain" onPress={openChecklist} />
            </>
          )}
        </Disclosure>
        {!ended && pc && passportText ? (
          <Disclosure
            title={pp.passport}
            icon={icon('person.text.rectangle', 'id-card-outline')}
            value={passportText}
            defaultOpen={passportProblem}
          >
            <TripPassportCard check={pc} />
          </Disclosure>
        ) : null}
      </ListSection>

      {/* Planlama: budget, shared expenses, notes, offline pack */}
      <ListSection title={pp.planning}>
        <ListRow
          title={t.dayPlan.row}
          icon={icon('calendar', 'calendar-outline')}
          subtitle={trip.plan?.text ?? t.dayPlan.rowStart}
          onPress={() => router.push({ pathname: '/trips/[id]/plan', params: { id: trip.id } })}
        />
        <Disclosure
          title={tr.budget}
          icon={icon('wallet.pass', 'wallet-outline')}
          subtitle={`${styleName} · ${plural(locale, t.calculator.daysCount, trip.days)} · ${trip.display.travelers}`}
          value={e && !trip.budgetSkipped ? `~${e.display.total}` : undefined}
        >
          {trip.budgetSkipped ? (
            <Text style={styles.muted}>{tr.budgetEnded}</Text>
          ) : e ? (
            <View style={{ gap: 4 }}>
              <Text style={styles.muted}>
                {`${e.display.totalLabel} · ${t.calculator.estimateBadge}`}
              </Text>
              <Text style={[textStyle.title2, { color: semantic.label }]}>{e.display.total}</Text>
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
              <Text style={[textStyle.footnote, { color: semantic.secondaryLabel }]}>
                {t.calculator.disclaimer}
              </Text>
            </View>
          ) : (
            <Notice text={tr.budgetError} />
          )}
        </Disclosure>
        <ExpensesRow
          subject={{ kind: 'trip', id: trip.id }}
          icon={icon('person.2', 'people-outline')}
        />
        <Disclosure
          title={tr.notes.title}
          icon={icon('note.text', 'create-outline')}
          subtitle={notes ? notes.slice(0, 60) : tr.notes.private}
        >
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
            kind="tinted"
            busy={notesState === 'busy'}
            onPress={() => void saveNotes()}
          />
        </Disclosure>
        {session.packsSupported && (packEntry || !ended) ? (
          <Disclosure
            title={t.offlinePack.title}
            icon={icon('icloud.and.arrow.down', 'cloud-download-outline')}
            value={packEntry ? status(true, t.offlinePack.saved) : undefined}
          >
            <OfflinePackCard tripId={trip.id} ended={ended} bare />
          </Disclosure>
        ) : null}
      </ListSection>

      {/* Səfər üçün: airports and partner offers behind closed rows */}
      <ListSection title={t.country.forTrip}>
        {showAirports ? (
          <Disclosure
            title={t.airportGuide.sectionTitle}
            icon={icon('airplane.arrival', 'navigate-outline')}
            value={trip.airports.map((a) => a.code).join(' · ') || undefined}
          >
            {trip.airportsError ? (
              <>
                <Text style={styles.muted}>{t.airportGuide.loadError}</Text>
                <Button label={t.airportGuide.retry} kind="tinted" onPress={() => void load()} />
              </>
            ) : (
              <>
                {trip.airports.map((a) => (
                  <AirportCardView
                    key={`${a.role ?? ''}-${a.code}`}
                    card={a}
                    compact
                    liveRoutes="button"
                    onMore={() =>
                      router.push({ pathname: '/airport/[iata]', params: { iata: a.code } })
                    }
                  />
                ))}
                {trip.arrivalChoice || trip.transitPickable || trip.transitAirports.length > 0 ? (
                  <Button
                    kind="plain"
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
              </>
            )}
          </Disclosure>
        ) : null}
        <Disclosure
          title={t.esim.title}
          icon={icon('simcard', 'cellular-outline')}
          value={cheapestEsim ? format(t.country.fromPrice, { price: cheapestEsim }) : undefined}
        >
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
                  kind="tinted"
                  onPress={() => open(p.href)}
                />
              </View>
            ))
          )}
        </Disclosure>
        {trip.slug ? (
          <Disclosure title={t.insurance.title} icon={icon('cross.case', 'medkit-outline')}>
            <InsuranceSection
              bare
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
          </Disclosure>
        ) : null}
        {trip.slug ? (
          <Disclosure title={t.tours.title} icon={icon('map', 'map-outline')}>
            <ToursSection bare slug={trip.slug} />
          </Disclosure>
        ) : null}
      </ListSection>

      {/* Xatırlatmalar: a sheet from the "…" menu */}
      <Modal
        visible={remindersOpen}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setRemindersOpen(false)}
      >
        <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Text
              accessibilityRole="header"
              style={[textStyle.title3, { flex: 1, color: semantic.label }]}
            >
              {r.title}
            </Text>
            <Button label={t.common.close} kind="plain" onPress={() => setRemindersOpen(false)} />
          </View>
          {ended ? (
            <Text style={styles.muted}>{r.ended}</Text>
          ) : (
            <>
              {!trip.hasChannel ? <Notice text={r.noChannel} /> : null}
              {saveError ? <Notice text={r.saveError} tone="error" /> : null}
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
        </ScrollView>
      </Modal>
    </ScrollView>
  );
}
