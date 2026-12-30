import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Alert as NativeAlert, ScrollView, View } from 'react-native';
import { Text } from '@/themed-text';
import { ApiError, errorMessageKey, nearestCalendarNights, type AlertDetail } from '@/api-core';
import { useI18n } from '@/i18n';
import { format, formatDate, formatDateTime, formatMoney, formatSignedMoney } from '@/i18n-core';
import { useSession } from '@/session';
import { colors, semantic, textStyle } from '@/theme';
import { AlertStatus } from '@/alert-status';
import { Button, Card, ErrorState, Loading, MoreButton, Notice, Toggle, styles } from '@/ui';
import { BuyAdviceErrorCard, BuyAdviceNoChannel, BuyAdvicePanel } from '@/buy-advice';

/** Simple bar chart of the latest checks; the target is drawn as a line. Data is also listed below. */
function PriceBars({ data, target }: { data: AlertDetail['history']; target: number }) {
  const points = data.filter((p) => p.priceCents !== null).slice(-24);
  if (points.length === 0) return null;
  const max = Math.max(target, ...points.map((p) => p.priceCents ?? 0)) * 1.1;
  const h = 120;
  return (
    <View
      style={{ height: h, flexDirection: 'row', alignItems: 'flex-end', gap: 3 }}
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
    >
      <View
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: (target / max) * h,
          borderTopWidth: 2,
          borderStyle: 'dashed',
          borderColor: colors.success,
        }}
      />
      {points.map((p, i) => {
        const v = p.priceCents ?? 0;
        return (
          <View
            key={`${p.capturedAt}-${i}`}
            style={{
              flex: 1,
              height: Math.max(4, (v / max) * h),
              borderTopLeftRadius: 4,
              borderTopRightRadius: 4,
              backgroundColor: v <= target ? colors.successFill : colors.brand,
            }}
          />
        );
      })}
    </View>
  );
}

export default function AlertDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, locale } = useI18n();
  const session = useSession();
  const router = useRouter();
  const [a, setA] = useState<AlertDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      setA(await session.features.alert(id, locale));
    } catch (e) {
      setError(t.mobile.common[errorMessageKey(e) ?? 'networkError']);
    }
  }, [session.features, id, t, locale]);

  useEffect(() => {
    void load();
  }, [load]);

  if (error) return <ErrorState message={error} onRetry={() => void load()} />;
  if (!a) return <Loading />;

  const route = format(t.alerts.list.route, { origin: a.origin, destination: a.destination });
  const prices = a.history.map((h) => h.priceCents).filter((p): p is number => p !== null);
  const [prev, last] = prices.slice(-2);
  const lastChange =
    prev !== undefined && last !== undefined && prices.length >= 2 && prev > 0
      ? `${formatSignedMoney(locale, last - prev, a.currency)} (${last >= prev ? '+' : '−'}${Math.abs(Math.round(((last - prev) / prev) * 100))}%)`
      : null;

  const toggle = async () => {
    if (busy) return;
    setBusy(true);
    setNotice(null);
    try {
      const updated = await session.features.setAlertActive(a.id, !a.active);
      setA({ ...a, ...updated });
      setNotice(updated.active ? t.alerts.toast.resumed : t.alerts.toast.paused);
    } catch (e) {
      setNotice(
        e instanceof ApiError && e.code === 'limit'
          ? t.alerts.errors.limit_reached
          : t.mobile.push.error,
      );
    } finally {
      setBusy(false);
    }
  };

  // "Tell me when it's a good time to buy": optimistic, reverted on error; free on every plan.
  const setBuyAdvice = async (on: boolean) => {
    const before = a;
    setA({ ...a, notifyBuyAdvice: on });
    setNotice(null);
    try {
      const updated = await session.features.setAlertBuyAdvice(a.id, on, locale);
      setA({ ...a, ...updated, history: a.history });
    } catch {
      setA(before);
      setNotice(t.trips.reminders.saveError);
    }
  };

  const remove = () =>
    NativeAlert.alert(t.alerts.detail.deleteConfirm, '', [
      { text: t.mobile.common.cancel, style: 'cancel' },
      {
        text: t.alerts.detail.delete,
        style: 'destructive',
        onPress: async () => {
          try {
            await session.features.deleteAlert(a.id);
            router.back();
          } catch {
            setNotice(t.mobile.push.error);
          }
        },
      },
    ]);

  const stat = (label: string, value: string) => (
    <View style={{ flex: 1, minWidth: 96, gap: 2 }}>
      <Text style={[textStyle.footnote, { color: semantic.secondaryLabel }]}>{label}</Text>
      <Text style={[textStyle.title3, { color: semantic.label }]}>{value}</Text>
    </View>
  );

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={{ padding: 16, gap: 16 }}
    >
      <Stack.Screen
        options={{
          title: route,
          headerRight: () => (
            <MoreButton
              label={t.alerts.detail.actions}
              actions={[
                {
                  label: a.active ? t.alerts.detail.pause : t.alerts.detail.resume,
                  onPress: () => void toggle(),
                },
                { label: t.alerts.detail.delete, onPress: remove, destructive: true },
              ]}
            />
          ),
        }}
      />
      <View style={{ gap: 6 }}>
        <Text style={styles.h1} accessibilityRole="header">
          {route}
        </Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
          <AlertStatus alert={a} />
          <Text style={[textStyle.subhead, { color: semantic.secondaryLabel }]}>
            {format(t.alerts.detail.window, {
              from: formatDate(locale, a.departFrom),
              to: formatDate(locale, a.departTo),
            })}
          </Text>
        </View>
      </View>
      <Button
        label={t.calendar.viewInCalendar}
        kind="filled"
        onPress={() =>
          router.push({
            pathname: '/calendar',
            params: {
              origin: a.origin,
              destination: a.destination,
              month: a.departFrom.slice(0, 7),
              nights: String(nearestCalendarNights(a.nights)),
              ...(nearestCalendarNights(a.nights) !== a.nights ? { asked: String(a.nights) } : {}),
            },
          })
        }
      />
      {notice ? <Notice text={notice} /> : null}

      <Card style={{ gap: 12 }}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 16 }}>
          {stat(
            t.alerts.list.current,
            a.lastPriceCents !== null
              ? formatMoney(locale, a.lastPriceCents, a.currency)
              : t.alerts.list.noPrice,
          )}
          {a.lowestPriceCents !== null
            ? stat(t.alerts.detail.lowestLabel, formatMoney(locale, a.lowestPriceCents, a.currency))
            : null}
          {lastChange ? stat(t.alerts.detail.lastChange, lastChange) : null}
        </View>
        <Text style={[textStyle.footnote, { color: semantic.secondaryLabel }]}>
          {[
            `${t.alerts.detail.target} ${formatMoney(locale, a.maxPriceCents, a.currency)}`,
            a.lastCheckedAt
              ? format(t.alerts.list.checked, { when: formatDateTime(locale, a.lastCheckedAt) })
              : t.alerts.list.neverChecked,
          ].join(' · ')}
        </Text>
      </Card>

      {a.buyAdviceError ? (
        <BuyAdviceErrorCard onRetry={() => void load()} />
      ) : a.buyAdvice ? (
        <BuyAdvicePanel
          advice={a.buyAdvice}
          paused={!a.active}
          switchSlot={
            <>
              {a.hasChannel === false ? <BuyAdviceNoChannel /> : null}
              <Toggle
                variant="switch"
                label={t.buyAdvice.notifySwitch}
                description={a.active ? t.buyAdvice.notifySwitchHint : t.buyAdvice.pausedHint}
                disabled={!a.active}
                value={a.notifyBuyAdvice ?? false}
                onChange={(v) => void setBuyAdvice(v)}
              />
            </>
          }
        />
      ) : null}

      <Card style={{ gap: 12 }}>
        <Text accessibilityRole="header" style={[textStyle.headline, { color: semantic.label }]}>
          {t.alerts.detail.historyTitle}
        </Text>
        {prices.length ? (
          <>
            <PriceBars data={a.history} target={a.maxPriceCents} />
            <Text style={styles.muted}>
              {format(t.alerts.detail.chartSummary, {
                count: prices.length,
                min: formatMoney(locale, Math.min(...prices), a.currency),
                max: formatMoney(locale, Math.max(...prices), a.currency),
                last: formatMoney(locale, prices[prices.length - 1] ?? 0, a.currency),
              })}
            </Text>
            {a.history
              .slice(-10)
              .reverse()
              .map((h, i) => (
                <View
                  key={`${h.capturedAt}-${i}`}
                  style={{ flexDirection: 'row', justifyContent: 'space-between' }}
                >
                  <Text style={styles.muted}>{formatDateTime(locale, h.capturedAt)}</Text>
                  <Text style={{ color: colors.text, fontWeight: '600' }}>
                    {h.priceCents !== null
                      ? formatMoney(locale, h.priceCents, a.currency)
                      : t.alerts.list.noPrice}
                  </Text>
                </View>
              ))}
          </>
        ) : (
          <Text style={styles.muted}>{t.alerts.detail.historyEmpty}</Text>
        )}
      </Card>
    </ScrollView>
  );
}
