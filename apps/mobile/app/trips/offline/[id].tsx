import Ionicons from '@expo/vector-icons/Ionicons';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import * as Clipboard from 'expo-clipboard';
import { AccessibilityInfo, Linking, Pressable, ScrollView, View } from 'react-native';
import { Text } from '@/themed-text';
import { AirportCardView } from '@/airport-card';
import { useI18n } from '@/i18n';
import { format, formatDate, languageName, plural } from '@/i18n-core';
import {
  dayAsLocalNoon,
  localDay,
  packAge,
  packCountdown,
  type OfflinePack,
  type PackLinkKind,
} from '@/offline-pack';
import { countdownLabel, updatedAt } from '@/offline-ui';
import { useSession } from '@/session';
import { colors, semantic, textStyle } from '@/theme';
import { DayHeader, PlanGroup, PlanItemRow } from '@/plan-ui';
import { countdownColors } from '@/trip-status';
import { Button, Card, Loading, Notice, VisaBadge, styles } from '@/ui';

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

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
      <Text style={[styles.muted, { flexShrink: 0 }]}>{label}</Text>
      <Text style={{ color: colors.text, fontWeight: '600', flex: 1, textAlign: 'right' }}>
        {value}
      </Text>
    </View>
  );
}

const hostOf = (url: string) => {
  const m = /^https?:\/\/([^/?#]+)/.exec(url);
  return m?.[1] ?? url;
};

/**
 * A link from the pack: opens online; offline it shows "internet lazımdır" and does nothing
 * else (the URL is selectable text, so it can be copied).
 */
function PackLink({ title, url, offline }: { title: string; url: string; offline: boolean }) {
  const { t } = useI18n();
  const o = t.offlinePack;
  const [hint, setHint] = useState<'needsInternet' | 'copied' | null>(null);
  const host = hostOf(url);
  const show = (key: 'needsInternet' | 'copied') => {
    setHint(key);
    AccessibilityInfo.announceForAccessibility(o[key]);
  };
  const copy = async () => {
    try {
      await Clipboard.setStringAsync(url);
      show('copied');
    } catch {
      /* clipboard unavailable: nothing to report */
    }
  };
  return (
    <View style={{ gap: 4 }}>
      <Pressable
        accessibilityRole="link"
        accessibilityLabel={offline ? format(o.linkA11y, { title, host }) : `${title}, ${host}`}
        accessibilityActions={[{ name: 'longpress', label: o.copy }]}
        onAccessibilityAction={(e) => e.nativeEvent.actionName === 'longpress' && void copy()}
        onPress={() => (offline ? show('needsInternet') : void Linking.openURL(url))}
        onLongPress={() => void copy()}
        style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 10 }}
      >
        <View style={{ flex: 1 }}>
          <Text style={{ color: colors.text, fontWeight: '600' }}>{title}</Text>
          <Text style={styles.muted}>{host}</Text>
        </View>
        <Ionicons name="open-outline" size={18} color={offline ? colors.muted : colors.brand} />
      </Pressable>
      {hint ? (
        <Text style={{ color: hint === 'copied' ? colors.success : colors.warnText }}>
          {o[hint]}
        </Text>
      ) : null}
    </View>
  );
}

export default function OfflinePackScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, locale } = useI18n();
  const session = useSession();
  const router = useRouter();
  const o = t.offlinePack;
  const [pack, setPack] = useState<OfflinePack | null | undefined>(undefined);
  const generatedAt = session.packs.find((p) => p.tripId === id)?.generatedAt;

  useEffect(() => {
    let live = true;
    void session.offlinePacks.load(id).then((p) => live && setPack(p));
    return () => {
      live = false;
    };
    // Re-read after a refresh replaced the pack.
  }, [session.offlinePacks, id, generatedAt]);

  if (pack === undefined && session.packsSupported) return <Loading />;
  if (!pack)
    return (
      <View style={{ padding: 16 }}>
        <Card style={{ gap: 12 }}>
          <Text style={{ fontSize: 17, fontWeight: '700', color: colors.text }}>{o.missing}</Text>
          <Button label={o.backToList} onPress={() => router.replace('/trips')} />
        </Card>
      </View>
    );

  const offline = session.offline;
  const now = new Date();
  const tr = t.trips;
  const cd = packCountdown(pack.trip.startDate, pack.trip.endDate, localDay(now));
  const c = countdownColors(cd.kind);
  const age = packAge(pack.generatedAt, now);
  const v = pack.visa;
  const e = pack.expenses;
  const linkTitle = (kind: PackLinkKind, provider: string | null) =>
    kind === 'appointment' && provider
      ? `${o.linkKinds.appointment} · ${provider}`
      : o.linkKinds[kind];
  const yesNo = (on: boolean, yes: string, no: string) => `${on ? '✓' : '×'} ${on ? yes : no}`;

  return (
    <ScrollView
      contentContainerStyle={{
        padding: 16,
        gap: 14,
        width: '100%',
        maxWidth: 640,
        alignSelf: 'center',
      }}
    >
      <Stack.Screen options={{ title: pack.trip.name }} />

      {/* 1. Header */}
      <Card style={{ gap: 10 }}>
        <Text
          style={styles.h1}
          accessibilityRole="header"
        >{`${pack.trip.flag} ${pack.trip.name}`}</Text>
        <Text style={styles.muted}>
          {`${pack.trip.display.range} · ${pack.trip.display.nights} · ${pack.trip.display.travelers}`}
        </Text>
        <View
          style={[
            styles.badge,
            { backgroundColor: c.bg, paddingHorizontal: 14, paddingVertical: 6 },
          ]}
        >
          <Text style={{ color: c.text, fontSize: 17, fontWeight: '700' }}>
            {countdownLabel(t, locale, cd)}
          </Text>
        </View>
      </Card>

      {/* 2. Freshness (always) */}
      <View style={{ gap: 8 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Ionicons name="cloud-done-outline" size={18} color={colors.success} />
          <Text style={{ color: colors.text }}>
            {format(o.updatedShort, { time: updatedAt(locale, pack.generatedAt) })}
          </Text>
        </View>
        {age.state === 'stale' ? <Notice text={format(o.stale, { n: age.days })} /> : null}
        {pack.locale !== locale ? (
          <Text style={styles.muted}>
            {format(o.contentLanguage, { language: languageName(locale, pack.locale) })}
          </Text>
        ) : null}
      </View>

      {/* 3. Visa */}
      <Section title={tr.visa}>
        {v.type ? <VisaBadge type={v.type} /> : null}
        {v.maxStayText ? <Text style={{ color: colors.text }}>{v.maxStayText}</Text> : null}
        {v.notes ? <Text style={{ color: colors.text, lineHeight: 20 }}>{v.notes}</Text> : null}
        {v.altEntry ? (
          <View
            style={{ gap: 4, padding: 12, borderRadius: 12, backgroundColor: colors.brandSoft }}
          >
            <Text style={{ fontWeight: '700', color: colors.text }}>{t.country.altTitle}</Text>
            <Text style={{ color: colors.text }}>{v.altEntry.visas.join(', ')}</Text>
            {v.altEntry.maxStayText ? (
              <Text style={styles.muted}>{v.altEntry.maxStayText}</Text>
            ) : null}
            {v.altEntry.conditions ? (
              <Text style={{ color: colors.text, lineHeight: 20 }}>{v.altEntry.conditions}</Text>
            ) : null}
          </View>
        ) : null}
        {v.checklist ? (
          <>
            <Text style={{ color: colors.text, fontWeight: '600' }}>
              {format(o.progress, {
                done: v.checklist.progress.done,
                total: v.checklist.progress.total,
              })}
            </Text>
            {v.checklist.items.map((i) => (
              <View
                key={i.id}
                accessible
                accessibilityRole="checkbox"
                accessibilityState={{ checked: i.checked, disabled: true }}
                accessibilityLabel={i.required ? `${i.label}, ${o.required}` : i.label}
                style={{
                  flexDirection: 'row',
                  gap: 10,
                  alignItems: 'flex-start',
                  paddingVertical: 4,
                }}
              >
                <Ionicons
                  name={i.checked ? 'checkbox' : 'square-outline'}
                  size={22}
                  color={i.checked ? colors.success : colors.muted}
                />
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={{ color: colors.text }}>
                    {i.label}
                    {i.required ? (
                      <Text
                        style={{ color: colors.warnText, fontWeight: '700' }}
                      >{` · ${o.required}`}</Text>
                    ) : null}
                  </Text>
                  {i.description ? <Text style={styles.muted}>{i.description}</Text> : null}
                </View>
              </View>
            ))}
            <Text style={styles.muted}>{o.readOnly}</Text>
          </>
        ) : v.visaFree ? (
          <Text style={styles.muted}>{tr.visaFree}</Text>
        ) : null}
      </Section>

      {/* 4. Country basics */}
      {/* Gün-gün plan (v3 packs): read-only; map links open only online. */}
      {pack.plan &&
      (pack.plan.days.some((d) => d.items.length > 0) || pack.plan.unplanned.length > 0) ? (
        <View style={{ gap: 12 }}>
          <Text accessibilityRole="header" style={[textStyle.title3, { color: semantic.label }]}>
            {t.dayPlan.title}
          </Text>
          {pack.plan.notesOmitted ? <Notice text={t.dayPlan.notesOmitted} /> : null}
          {pack.plan.itemsOmitted > 0 ? (
            <Notice text={plural(locale, t.dayPlan.itemsOmitted, pack.plan.itemsOmitted)} />
          ) : null}
          {pack.plan.days
            .filter((d) => d.items.length > 0)
            .map((d) => (
              <View key={d.day} style={{ gap: 8 }}>
                <DayHeader
                  title={d.title}
                  dateText={d.dateText}
                  routeUrl={d.routeUrl}
                  routeLabel={t.dayPlan.route}
                />
                <PlanGroup>
                  {d.items.map((i) => (
                    <PlanItemRow
                      key={i.id}
                      item={i}
                      mapLabel={format(t.dayPlan.openMapFor, { title: i.title })}
                    />
                  ))}
                </PlanGroup>
              </View>
            ))}
          {pack.plan.unplanned.length ? (
            <View style={{ gap: 8 }}>
              <Text style={[textStyle.headline, { color: semantic.label }]}>
                {t.dayPlan.unplanned}
              </Text>
              <PlanGroup>
                {pack.plan.unplanned.map((i) => (
                  <PlanItemRow
                    key={i.id}
                    item={i}
                    mapLabel={format(t.dayPlan.openMapFor, { title: i.title })}
                  />
                ))}
              </PlanGroup>
            </View>
          ) : null}
        </View>
      ) : null}

      {/* Airport cards (pack v2); links need the internet */}
      {(pack.airports?.length ?? 0) > 0 || pack.airportsOmitted ? (
        <Section title={t.airportGuide.sectionTitle}>
          {pack.airportsOmitted ? <Notice text={t.airportGuide.packOmitted} /> : null}
          {(pack.airports ?? []).map((a) => (
            <AirportCardView key={`${a.role ?? ''}-${a.code}`} card={a} offline />
          ))}
        </Section>
      ) : null}

      {pack.country ? (
        <Section title={o.country}>
          <Fact
            label={o.currency}
            value={
              pack.country.currencyName
                ? `${pack.country.currency} (${pack.country.currencyName})`
                : pack.country.currency
            }
          />
          {pack.country.rate ? (
            <Fact
              label={o.rate}
              value={format(o.rateLine, {
                from: pack.country.rate.from,
                value: pack.country.rate.value,
                to: pack.country.rate.to,
                source:
                  pack.country.rate.source === 'mock'
                    ? t.expenses.rateMock
                    : pack.country.rate.source.toUpperCase(),
                date: formatDate(locale, dayAsLocalNoon(pack.country.rate.date)),
              })}
            />
          ) : null}
          {pack.country.plugType ? <Fact label={o.plug} value={pack.country.plugType} /> : null}
          {pack.country.language ? <Fact label={o.language} value={pack.country.language} /> : null}
          {pack.country.tips.length > 0 ? (
            <View style={{ gap: 4 }}>
              <Text style={styles.label}>{o.tips}</Text>
              {pack.country.tips.map((tip, i) => (
                <Text key={i} style={{ color: colors.text, lineHeight: 20 }}>{`• ${tip}`}</Text>
              ))}
            </View>
          ) : null}
        </Section>
      ) : null}

      {/* 5. Flight & hotel */}
      <Section title={tr.flightHotel}>
        <Text style={{ color: colors.text, fontWeight: '600' }}>{tr.flight}</Text>
        {pack.flightHotel.savedFlightText ? (
          <Text style={styles.muted}>
            {format(tr.savedPrice, { amount: pack.flightHotel.savedFlightText })}
          </Text>
        ) : null}
        <Text style={{ color: pack.flightHotel.flightBought ? colors.success : colors.muted }}>
          {yesNo(pack.flightHotel.flightBought, tr.flightBought, tr.flightNotBought)}
        </Text>
        {pack.flightHotel.flightUrl ? (
          <PackLink title={tr.openFlight} url={pack.flightHotel.flightUrl} offline={offline} />
        ) : null}
        <View style={{ height: 1, backgroundColor: colors.border, marginVertical: 4 }} />
        <Text style={{ color: colors.text, fontWeight: '600' }}>{tr.hotel}</Text>
        {pack.flightHotel.savedHotelText ? (
          <Text style={styles.muted}>
            {format(tr.savedPrice, { amount: pack.flightHotel.savedHotelText })}
          </Text>
        ) : null}
        <Text style={{ color: pack.flightHotel.hotelBooked ? colors.success : colors.muted }}>
          {yesNo(pack.flightHotel.hotelBooked, tr.hotelBooked, tr.hotelNotBooked)}
        </Text>
        {pack.flightHotel.hotelUrl ? (
          <PackLink title={tr.openHotel} url={pack.flightHotel.hotelUrl} offline={offline} />
        ) : null}
      </Section>

      {/* 6. Expenses (balances only) */}
      {e ? (
        <Section title={t.expenses.title}>
          {e.me ? (
            <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start' }}>
              <Ionicons
                name={
                  e.me.direction === 'owes'
                    ? 'arrow-up-outline'
                    : e.me.direction === 'owed'
                      ? 'arrow-down-outline'
                      : 'checkmark-circle-outline'
                }
                size={20}
                color={
                  e.me.direction === 'owes'
                    ? colors.danger
                    : e.me.direction === 'owed'
                      ? colors.success
                      : colors.text
                }
              />
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>{o.myBalance}</Text>
                <Text style={{ color: colors.text, fontWeight: '700' }}>{e.summary}</Text>
              </View>
            </View>
          ) : (
            <Text style={{ color: colors.text, fontWeight: '700' }}>{e.summary}</Text>
          )}
          <Text style={styles.muted}>{e.total}</Text>
          {e.transfers.length > 0 ? (
            <View style={{ gap: 6 }}>
              <Text style={styles.label}>{o.transfers}</Text>
              {e.transfers.map((x, i) => (
                <View key={i} style={{ flexDirection: 'row', gap: 8 }}>
                  <Text style={{ color: colors.text, flex: 1 }}>{`${x.from} → ${x.to}`}</Text>
                  <Text
                    style={{ color: colors.text, fontWeight: '600', fontVariant: ['tabular-nums'] }}
                  >
                    {x.amount}
                  </Text>
                </View>
              ))}
            </View>
          ) : null}
          <View style={{ gap: 6 }}>
            <Text style={styles.label}>{t.expenses.balancesTitle}</Text>
            {e.balances.map((b, i) => (
              <View key={i} style={{ gap: 2 }}>
                <Text style={{ color: colors.text, fontWeight: b.isMe ? '700' : '400' }}>
                  {b.name}
                </Text>
                <Text
                  style={{
                    color:
                      b.direction === 'owes'
                        ? colors.danger
                        : b.direction === 'owed'
                          ? colors.success
                          : colors.muted,
                    fontVariant: ['tabular-nums'],
                  }}
                >
                  {b.direction === 'settled' ? b.word : `${b.word} · ${b.balance}`}
                </Text>
              </View>
            ))}
          </View>
          <Text style={{ color: colors.muted, fontSize: 12 }}>
            {format(o.expensesNote, { time: updatedAt(locale, pack.generatedAt) })}
          </Text>
        </Section>
      ) : null}

      {/* 7. Budget */}
      {pack.budget ? (
        <Section title={`${tr.budget} · ${t.calculator.estimateBadge}`}>
          <Text style={{ fontSize: 26, fontWeight: '800', color: colors.text }}>
            {pack.budget.total}
          </Text>
          <Text style={styles.muted}>
            {`${plural(locale, t.calculator.daysCount, pack.trip.days)} · ${pack.trip.display.travelers}`}
          </Text>
        </Section>
      ) : null}

      {/* 8. Notes */}
      {pack.notes ? (
        <Section title={tr.notes.title}>
          <Text selectable style={{ color: colors.text, lineHeight: 22 }}>
            {pack.notes}
          </Text>
        </Section>
      ) : null}

      {/* 9. Official links */}
      {pack.links.length > 0 ? (
        <Section title={o.links}>
          {pack.links.map((l) => (
            <PackLink
              key={l.kind + l.url}
              title={linkTitle(l.kind, l.provider)}
              url={l.url}
              offline={offline}
            />
          ))}
        </Section>
      ) : null}

      {/* 10. Back to the live page (online only) */}
      {!offline ? (
        <Button
          label={o.openTrip}
          kind="secondary"
          onPress={() => router.push({ pathname: '/trips/[id]', params: { id: pack.tripId } })}
        />
      ) : null}
    </ScrollView>
  );
}
