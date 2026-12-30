import Ionicons from '@expo/vector-icons/Ionicons';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Linking, Modal, Pressable, View } from 'react-native';
import { Text } from './themed-text';
import {
  DEFAULT_INSURANCE_FILTERS,
  activeInsuranceFilters,
  type InsuranceFilters,
  type InsuranceOffer,
  type InsuranceResult,
  type InsuranceWindow,
  type ToursResult,
} from './api-core';
import { useI18n } from './i18n';
import { format } from './i18n-core';
import { useSession } from './session';
import { colors, radius } from './theme';
import { Button, Card, Chip, Notice, Toggle, styles } from './ui';

const PAGE = 6;

function Header({
  icon,
  title,
  subtitle,
}: {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  title: string;
  subtitle?: string;
}) {
  return (
    <View style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}>
      <Ionicons
        name={icon}
        size={22}
        color={colors.success}
        accessibilityElementsHidden
        importantForAccessibility="no"
      />
      <View style={{ flex: 1, gap: 2 }}>
        <Text
          accessibilityRole="header"
          style={{ fontSize: 17, fontWeight: '700', color: colors.text }}
        >
          {title}
        </Text>
        {subtitle ? <Text style={[styles.muted, { fontSize: 13 }]}>{subtitle}</Text> : null}
      </View>
    </View>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ flexBasis: '46%', flexGrow: 1 }}>
      <Text style={{ color: colors.muted, fontSize: 12 }}>{label}</Text>
      <Text style={{ color: colors.text, fontWeight: '600' }}>{value}</Text>
    </View>
  );
}

function OfferRow({ q, hasRequirement }: { q: InsuranceOffer; hasRequirement: boolean }) {
  const { t } = useI18n();
  const l = t.insurance;
  const yesNo = (v: boolean | null) => (v === null ? `— ${l.unknown}` : v ? l.yes : l.no);
  const schengen =
    q.schengenValid === null
      ? `— ${l.unknown}`
      : `${q.schengenValid ? '✓' : '✕'} ${yesNo(q.schengenValid)}`;
  return (
    <View
      style={{
        gap: 8,
        padding: 12,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: colors.border,
      }}
    >
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start' }}>
        <View style={{ flex: 1 }}>
          <Text
            accessibilityRole="header"
            style={{ color: colors.text, fontWeight: '700', fontSize: 16 }}
          >
            {q.insurerName}
          </Text>
          <Text style={styles.muted}>{q.planName}</Text>
        </View>
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 4,
            backgroundColor: colors.bg,
            borderRadius: 999,
            paddingHorizontal: 10,
            paddingVertical: 4,
          }}
        >
          <Ionicons
            name={q.market === 'local' ? 'location-outline' : 'globe-outline'}
            size={14}
            color={colors.text}
            accessibilityElementsHidden
            importantForAccessibility="no"
          />
          <Text style={{ color: colors.text, fontSize: 13, fontWeight: '600' }}>
            {q.market === 'local' ? l.local : l.international}
          </Text>
        </View>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <Fact label={l.cover} value={q.display.cover ?? '—'} />
        <Fact label={l.medical} value={yesNo(q.medical)} />
        <Fact label={l.schengenValid} value={schengen} />
        <Fact label={l.deductible} value={q.display.deductible ?? '—'} />
      </View>
      {hasRequirement ? (
        <Text
          style={{
            fontSize: 13,
            fontWeight: '600',
            color:
              q.meetsRequirement === true
                ? colors.success
                : q.meetsRequirement === false
                  ? colors.warnText
                  : colors.muted,
          }}
        >
          {q.meetsRequirement === true
            ? `✓ ${l.meetsRequirement}`
            : q.meetsRequirement === false
              ? `⚠ ${l.belowRequirement}`
              : l.checkRequirement}
        </Text>
      ) : null}
      <Text
        style={{ color: colors.text, fontSize: 20, fontWeight: '800' }}
        accessibilityHint={q.approx ? l.approxHint : undefined}
      >
        {q.display.price}
      </Text>
      <Button
        label={format(l.buy, { insurer: q.insurerName })}
        onPress={() => void Linking.openURL(q.href)}
      />
      <Pressable
        accessibilityRole="link"
        accessibilityLabel={format(l.termsAria, { insurer: q.insurerName, plan: q.planName })}
        onPress={() => void Linking.openURL(q.termsUrl)}
        style={{ minHeight: 44, justifyContent: 'center' }}
      >
        <Text style={{ color: colors.brand, fontWeight: '600' }}>{`${l.terms} ↗`}</Text>
      </Pressable>
    </View>
  );
}

function FilterSheet({
  data,
  filters,
  onChange,
  onClose,
}: {
  data: InsuranceResult;
  filters: InsuranceFilters;
  onChange: (f: InsuranceFilters) => void;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const l = t.insurance;
  const same = (a: InsuranceFilters['minCover'], b: InsuranceFilters['minCover']) =>
    a === b || (!!a && !!b && a.amount === b.amount && a.currency === b.currency);
  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={l.done}
        onPress={onClose}
        style={{ flex: 1, backgroundColor: 'rgba(15,23,42,0.4)' }}
      />
      <View
        accessibilityViewIsModal
        style={{
          backgroundColor: colors.card,
          borderTopLeftRadius: radius + 8,
          borderTopRightRadius: radius + 8,
          padding: 20,
          paddingBottom: 32,
          gap: 14,
        }}
      >
        <Text
          accessibilityRole="header"
          style={{ fontSize: 18, fontWeight: '700', color: colors.text }}
        >
          {l.filtersTitle}
        </Text>
        <Toggle
          variant="switch"
          label={l.filterSchengen}
          value={filters.schengenOnly}
          onChange={(v) => onChange({ ...filters, schengenOnly: v })}
        />
        {data.coverOptions.length > 1 ? (
          <View style={{ gap: 6 }}>
            <Text style={styles.label}>{l.minCover}</Text>
            <View
              style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}
              accessibilityRole="radiogroup"
              accessibilityLabel={l.minCover}
            >
              <Chip
                radio
                label={l.allCovers}
                selected={filters.minCover === null}
                onPress={() => onChange({ ...filters, minCover: null })}
              />
              {data.coverOptions.map((c) => {
                const value = { amount: c.amount, currency: c.currency };
                return (
                  <Chip
                    key={`${c.currency}:${c.amount}`}
                    radio
                    label={c.label}
                    selected={same(filters.minCover, value)}
                    onPress={() => onChange({ ...filters, minCover: value })}
                  />
                );
              })}
            </View>
          </View>
        ) : null}
        <View style={{ gap: 6 }}>
          <Text style={styles.label}>{l.sortLabel}</Text>
          <View
            style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}
            accessibilityRole="radiogroup"
            accessibilityLabel={l.sortLabel}
          >
            {(['price', 'cover'] as const).map((s) => (
              <Chip
                key={s}
                radio
                label={s === 'price' ? l.sortPrice : l.sortCover}
                selected={filters.sort === s}
                onPress={() => onChange({ ...filters, sort: s })}
              />
            ))}
          </View>
        </View>
        <Text accessibilityLiveRegion="polite" style={styles.muted}>
          {data.display.count}
        </Text>
        <Button label={l.done} onPress={onClose} />
      </View>
    </Modal>
  );
}

/**
 * Neutral comparison of local and international insurance offers (country and trip screens):
 * the user filters, sorts and chooses; no row is pre-selected or highlighted.
 */
export function InsuranceSection({
  slug,
  dates,
  subtitle,
  bare = false,
}: {
  slug: string;
  dates: InsuranceWindow;
  /** Trip screen: the trip's dates and travellers (else the API's "7 günlük səfər üçün"). */
  subtitle?: string;
  /** Inside a disclosure row that already shows the title (country screen). */
  bare?: boolean;
}) {
  const { t, locale } = useI18n();
  const session = useSession();
  const l = t.insurance;
  const [filters, setFilters] = useState<InsuranceFilters>(DEFAULT_INSURANCE_FILTERS);
  const [data, setData] = useState<InsuranceResult | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(true);
  const [sheet, setSheet] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const { start, end, travelers } = dates;

  const load = useCallback(async () => {
    setBusy(true);
    setFailed(false);
    try {
      setData(
        await session.more.insurance(
          slug,
          { start, end, travelers },
          filters,
          locale,
          session.passport,
        ),
      );
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }, [session.more, session.passport, slug, start, end, travelers, filters, locale]);

  useEffect(() => {
    void load();
  }, [load]);

  const active = activeInsuranceFilters(filters);
  const rows = data?.items ?? [];
  const visible = showAll ? rows : rows.slice(0, PAGE);

  const Wrap = bare ? View : Card;
  const sub = subtitle ?? data?.display.subtitle;
  return (
    <Wrap style={{ gap: 12 }}>
      {bare ? (
        sub ? (
          <Text style={[styles.muted, { fontSize: 13 }]}>{sub}</Text>
        ) : null
      ) : (
        <Header icon="shield-checkmark-outline" title={l.title} subtitle={sub} />
      )}
      <View style={{ backgroundColor: colors.bg, borderRadius: 12, padding: 12 }}>
        <Text style={{ color: colors.text, lineHeight: 20 }}>{`ⓘ ${l.disclaimer}`}</Text>
      </View>
      {data?.requirement ? (
        <View style={{ gap: 4 }}>
          <Text style={{ color: colors.text, lineHeight: 20 }}>{data.requirement.line}</Text>
          <Pressable
            accessibilityRole="link"
            onPress={() => void Linking.openURL(data.requirement?.sourceUrl ?? '')}
            style={{ minHeight: 44, justifyContent: 'center' }}
          >
            <Text style={{ color: colors.brand, fontWeight: '600' }}>{`${l.source} ↗`}</Text>
          </Pressable>
        </View>
      ) : null}

      {busy && !data ? (
        <View accessibilityLabel={t.mobile.common.loading} style={{ paddingVertical: 24 }}>
          <ActivityIndicator color={colors.brand} />
        </View>
      ) : failed || !data || data.status === 'error' ? (
        <View style={{ gap: 8 }}>
          <Notice text={l.error} tone="error" />
          <Button label={l.retry} kind="secondary" onPress={() => void load()} />
        </View>
      ) : data.total === 0 ? (
        <Text style={styles.muted}>{l.empty}</Text>
      ) : (
        <>
          <Button
            label={format(l.filtersButton, { n: active })}
            kind="secondary"
            onPress={() => setSheet(true)}
          />
          <Text accessibilityLiveRegion="polite" style={styles.muted}>
            {data.display.count}
          </Text>
          {busy ? <ActivityIndicator color={colors.brand} /> : null}
          {rows.length === 0 ? (
            <View style={{ gap: 8 }}>
              <Text style={styles.muted}>{l.noMatch}</Text>
              <Button
                label={l.clearFilters}
                kind="secondary"
                onPress={() => setFilters(DEFAULT_INSURANCE_FILTERS)}
              />
            </View>
          ) : (
            visible.map((q) => (
              <OfferRow key={q.id} q={q} hasRequirement={data.requirement !== null} />
            ))
          )}
          {!showAll && rows.length > PAGE ? (
            <Button
              label={format(l.showMore, { n: rows.length - PAGE })}
              kind="secondary"
              onPress={() => setShowAll(true)}
            />
          ) : null}
          {data.failedMarkets.length > 0 ? (
            <View style={{ gap: 8 }}>
              <Notice
                text={data.failedMarkets
                  .map((m) =>
                    format(l.partialError, { market: m === 'local' ? l.local : l.international }),
                  )
                  .join(' ')}
              />
              <Button label={l.retry} kind="secondary" onPress={() => void load()} />
            </View>
          ) : null}
          {data.isMock ? <Notice text={l.mockNotice} /> : null}
          {sheet ? (
            <FilterSheet
              data={data}
              filters={filters}
              onChange={setFilters}
              onClose={() => setSheet(false)}
            />
          ) : null}
        </>
      )}
    </Wrap>
  );
}

/** Up to 3 tours from the tours partner (country and trip screens). */
export function ToursSection({ slug, bare = false }: { slug: string; bare?: boolean }) {
  const { t, locale } = useI18n();
  const session = useSession();
  const l = t.tours;
  const [data, setData] = useState<ToursResult | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    setFailed(false);
    try {
      setData(await session.more.tours(slug, locale));
    } catch {
      setFailed(true);
    }
  }, [session.more, slug, locale]);

  useEffect(() => {
    void load();
  }, [load]);

  const Wrap = bare ? View : Card;
  return (
    <Wrap style={{ gap: 12 }}>
      {bare ? (
        <Text style={[styles.muted, { fontSize: 13 }]}>{l.subtitle}</Text>
      ) : (
        <Header icon="map-outline" title={l.title} subtitle={l.subtitle} />
      )}
      {failed ? (
        <View style={{ gap: 8 }}>
          <Notice text={l.error} tone="error" />
          <Button label={l.retry} kind="secondary" onPress={() => void load()} />
        </View>
      ) : !data ? (
        <ActivityIndicator color={colors.brand} accessibilityLabel={t.mobile.common.loading} />
      ) : data.items.length === 0 ? (
        <Text style={styles.muted}>{l.empty}</Text>
      ) : (
        <>
          {data.items.map((o) => (
            <View
              key={o.id}
              style={{
                gap: 6,
                padding: 12,
                borderRadius: 12,
                borderWidth: 1,
                borderColor: colors.border,
              }}
            >
              <Text style={{ color: colors.text, fontWeight: '700' }}>{o.title}</Text>
              <Text style={styles.muted}>
                {[
                  o.display.duration && `🕑 ${o.display.duration}`,
                  o.display.rating && `★ ${o.display.rating}`,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </Text>
              <Text style={{ color: colors.text, fontSize: 18, fontWeight: '800' }}>
                {o.display.price}
              </Text>
              <Button
                label={l.open}
                kind="secondary"
                onPress={() => void Linking.openURL(o.href)}
              />
            </View>
          ))}
          {data.isMock ? <Notice text={l.mockNotice} /> : null}
        </>
      )}
    </Wrap>
  );
}
