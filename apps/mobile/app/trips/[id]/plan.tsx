import { Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
  Alert as NativeAlert,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  TextInput,
  View,
} from 'react-native';
import { Text } from '@/themed-text';
import { ApiError, errorMessageKey } from '@/api-core';
import { AppIcon } from '@/app-icon';
import { useI18n } from '@/i18n';
import { format } from '@/i18n-core';
import {
  PLAN_NOTE_MAX,
  PLAN_PLACE_MAX,
  PLAN_TITLE_MAX,
  markPlanChanged,
  type PlanCategory,
  type PlanDay,
  type PlanItem,
  type TripPlan,
} from '@/plan-api';
import { useSession } from '@/session';
import { colors, radii, semantic, textStyle } from '@/theme';
import { Button, Chip, ErrorState, Loading, Notice, styles } from '@/ui';
import { DayHeader, PlanGroup, PlanItemRow } from '@/plan-ui';

type Draft = {
  id: string | null;
  title: string;
  startTime: string;
  endTime: string;
  category: PlanCategory;
  place: string;
  note: string;
  day: string;
};

const draftOf = (item: PlanItem | null, day: string): Draft => ({
  id: item?.id ?? null,
  title: item?.title ?? '',
  startTime: item?.startTime ?? '',
  endTime: item?.endTime ?? '',
  category: item?.category ?? 'sight',
  place: item?.place ?? '',
  note: item?.note ?? '',
  day,
});

/**
 * Gün-gün plan: days 1…N with items (time order, manual order for untimed), Plansız, add / edit
 * in a sheet, move up / down / to another day, delete (confirmed), Google Maps links.
 */
export default function TripPlanScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, locale } = useI18n();
  const dp = t.dayPlan;
  const f = dp.form;
  const session = useSession();
  const [plan, setPlan] = useState<TripPlan | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [moving, setMoving] = useState<PlanItem | null>(null);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    setError(null);
    try {
      setPlan(await session.plan.get(id, locale));
    } catch (e) {
      setError(t.mobile.common[errorMessageKey(e) ?? 'networkError']);
    }
  }, [session.plan, id, locale, t]);

  useEffect(() => {
    void load();
  }, [load]);

  if (error) return <ErrorState message={error} onRetry={() => void load()} />;
  if (!plan) return <Loading />;

  const errText = (code: string | undefined, limit?: number) =>
    code
      ? format(dp.errors[code as keyof typeof dp.errors] ?? dp.errors.generic, {
          limit: limit ?? (code === 'trip_full' ? plan.limits.perTrip : plan.limits.perDay),
        })
      : null;

  const act = async (run: () => Promise<unknown>) => {
    setActionError(null);
    try {
      await run();
      markPlanChanged(id);
      await load();
    } catch (e) {
      setActionError(
        e instanceof ApiError && e.status !== 0 ? errText(e.code) : t.mobile.common.networkError,
      );
    }
  };

  const save = async () => {
    if (!draft) return;
    setBusy(true);
    setFormError(null);
    setFieldErrors({});
    const body = {
      title: draft.title,
      startTime: draft.startTime.trim() || null,
      endTime: draft.endTime.trim() || null,
      category: draft.category,
      place: draft.place.trim() || null,
      note: draft.note.trim() || null,
      day: draft.day === 'none' ? null : Number(draft.day),
    };
    try {
      if (draft.id) await session.plan.update(id, draft.id, body, locale);
      else await session.plan.add(id, body, locale);
      markPlanChanged(id);
      setDraft(null);
      await load();
    } catch (e) {
      if (e instanceof ApiError && e.errors) setFieldErrors(e.errors);
      else if (e instanceof ApiError && e.status !== 0) setFormError(errText(e.code));
      else setFormError(t.mobile.common.networkError);
    } finally {
      setBusy(false);
    }
  };

  const remove = (item: PlanItem) =>
    NativeAlert.alert(dp.deleteTitle, `${item.title}. ${dp.deleteText}`, [
      { text: dp.cancel, style: 'cancel' },
      {
        text: dp.delete,
        style: 'destructive',
        onPress: () => void act(() => session.plan.remove(id, item.id)),
      },
    ]);

  const actionsFor = (item: PlanItem) => [
    {
      label: dp.edit,
      onPress: () => {
        setFieldErrors({});
        setFormError(null);
        setDraft(draftOf(item, item.day === null ? 'none' : String(item.day)));
      },
    },
    ...(item.canUp
      ? [
          {
            label: dp.moveUp,
            onPress: () => void act(() => session.plan.move(id, item.id, { direction: 'up' })),
          },
        ]
      : []),
    ...(item.canDown
      ? [
          {
            label: dp.moveDown,
            onPress: () => void act(() => session.plan.move(id, item.id, { direction: 'down' })),
          },
        ]
      : []),
    { label: dp.moveTo, onPress: () => setMoving(item) },
    { label: dp.delete, onPress: () => remove(item), destructive: true },
  ];

  const row = (item: PlanItem) => (
    <PlanItemRow
      key={item.id}
      item={item}
      mapLabel={format(dp.openMapFor, { title: item.title })}
      menuLabel={format(dp.menu, { title: item.title })}
      actions={plan.canEdit ? actionsFor(item) : undefined}
    />
  );

  const addRow = (d: PlanDay) => (
    <Pressable
      key="add"
      accessibilityRole="button"
      accessibilityLabel={format(dp.addTo, { day: d.title })}
      onPress={() => {
        setFieldErrors({});
        setFormError(null);
        setDraft(draftOf(null, String(d.day)));
      }}
      style={({ pressed }) => ({
        minHeight: 44,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        paddingHorizontal: 16,
        opacity: pressed ? 0.6 : 1,
      })}
    >
      <AppIcon sf="plus" ion="add" size={20} color={semantic.tint} />
      <Text style={[textStyle.body, { color: semantic.tint, fontWeight: '600' }]}>{dp.add}</Text>
    </Pressable>
  );

  const canAdd = plan.canEdit && !plan.tripFull;
  const fe = (k: string) => errText(fieldErrors[k]);
  const input = (k: string) => [
    styles.input,
    { borderRadius: radii.control },
    fe(k) ? { borderColor: semantic.destructive } : null,
  ];
  const hint = (k: string, text?: string) =>
    fe(k) || text ? (
      <Text
        style={[
          textStyle.footnote,
          { color: fe(k) ? semantic.destructive : semantic.secondaryLabel },
        ]}
      >
        {fe(k) ?? text}
      </Text>
    ) : null;

  return (
    <View style={{ flex: 1 }}>
      <Stack.Screen options={{ title: dp.title }} />
      <ScrollView
        contentContainerStyle={{ padding: 16, gap: 20, paddingBottom: 48 }}
        refreshControl={<RefreshControl refreshing={false} onRefresh={() => void load()} />}
      >
        <View style={{ gap: 4 }}>
          <Text style={[textStyle.headline, { color: semantic.label }]}>
            {`${plan.trip.flag} ${plan.trip.name}`}
          </Text>
          <Text style={styles.muted}>{plan.trip.range}</Text>
          {plan.access === 'member' && plan.canEdit ? (
            <Text style={styles.muted}>{dp.shared}</Text>
          ) : null}
        </View>
        {!plan.canEdit ? <Notice text={dp.readOnly} /> : null}
        {plan.tripFull && plan.canEdit ? (
          <Text style={styles.muted}>{format(dp.tripFull, { limit: plan.limits.perTrip })}</Text>
        ) : null}
        {actionError ? <Notice tone="error" text={actionError} /> : null}

        {plan.days.map((d) => (
          <View key={d.day} style={{ gap: 8 }}>
            <DayHeader
              title={d.title}
              dateText={d.dateText}
              routeUrl={d.routeUrl}
              routeLabel={dp.route}
            />
            {plan.travelNotes?.[String(d.day)]?.map((line) => (
              <Text
                key={line}
                testID="plan-transit"
                style={[
                  textStyle.footnote,
                  { color: semantic.secondaryLabel, paddingHorizontal: 4 },
                ]}
              >
                {line}
              </Text>
            ))}
            <PlanGroup>
              {[
                ...d.items.map(row),
                ...(canAdd && !d.full
                  ? [addRow(d)]
                  : d.full && plan.canEdit
                    ? [
                        <Text
                          key="full"
                          style={[
                            textStyle.footnote,
                            { color: semantic.secondaryLabel, padding: 16 },
                          ]}
                        >
                          {d.fullText}
                        </Text>,
                      ]
                    : []),
              ]}
            </PlanGroup>
            {d.routeNote ? (
              <Text style={[styles.muted, { paddingHorizontal: 4 }]}>{d.routeNote}</Text>
            ) : null}
          </View>
        ))}

        {plan.unplanned.length ? (
          <View style={{ gap: 8 }}>
            <Text
              accessibilityRole="header"
              style={[textStyle.title3, { color: semantic.label, paddingHorizontal: 4 }]}
            >
              {dp.unplanned}
            </Text>
            <Text style={[styles.muted, { paddingHorizontal: 4 }]}>{dp.unplannedHint}</Text>
            <PlanGroup>{plan.unplanned.map(row)}</PlanGroup>
          </View>
        ) : null}

        <Text style={[textStyle.footnote, { color: semantic.secondaryLabel }]}>{dp.privacy}</Text>
      </ScrollView>

      {/* Add / edit */}
      <Modal
        visible={draft !== null}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setDraft(null)}
      >
        {draft ? (
          <ScrollView
            contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 48 }}
            keyboardShouldPersistTaps="handled"
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <Text
                accessibilityRole="header"
                style={[textStyle.title3, { flex: 1, color: semantic.label }]}
              >
                {draft.id ? f.editTitle : f.addTitle}
              </Text>
              <Button label={dp.close} kind="plain" onPress={() => setDraft(null)} />
            </View>
            <View style={{ gap: 6 }}>
              <Text style={styles.label}>{f.title}</Text>
              <TextInput
                value={draft.title}
                onChangeText={(v) => setDraft({ ...draft, title: v })}
                placeholder={f.titlePlaceholder}
                placeholderTextColor={colors.muted}
                maxLength={PLAN_TITLE_MAX}
                accessibilityLabel={f.title}
                style={input('title')}
              />
              {hint('title')}
            </View>
            <View style={{ gap: 6 }} accessibilityRole="radiogroup" accessibilityLabel={f.day}>
              <Text style={styles.label}>{f.day}</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {plan.dayOptions.map((o) => (
                  <Chip
                    key={o.value}
                    radio
                    label={
                      o.value === 'none'
                        ? dp.unplanned
                        : (plan.days.find((d) => String(d.day) === o.value)?.title ?? o.label)
                    }
                    selected={draft.day === o.value}
                    onPress={() => setDraft({ ...draft, day: o.value })}
                  />
                ))}
              </View>
              {hint('day', plan.days.find((d) => String(d.day) === draft.day)?.dateText)}
            </View>
            <View style={{ flexDirection: 'row', gap: 12 }}>
              {(['startTime', 'endTime'] as const).map((k) => (
                <View key={k} style={{ flex: 1, gap: 6 }}>
                  <Text style={styles.label}>{k === 'startTime' ? f.start : f.end}</Text>
                  <TextInput
                    value={draft[k]}
                    onChangeText={(v) =>
                      setDraft({ ...draft, [k]: v.replace(/[^\d:]/g, '').slice(0, 5) })
                    }
                    placeholder="10:00"
                    placeholderTextColor={colors.muted}
                    keyboardType="numbers-and-punctuation"
                    maxLength={5}
                    accessibilityLabel={k === 'startTime' ? f.start : f.end}
                    accessibilityHint={f.timeHint}
                    style={input(k)}
                  />
                  {hint(k, k === 'startTime' ? f.timeHint : undefined)}
                </View>
              ))}
            </View>
            <View style={{ gap: 6 }} accessibilityRole="radiogroup" accessibilityLabel={f.category}>
              <Text style={styles.label}>{f.category}</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {plan.categories.map((c) => (
                  <Chip
                    key={c.value}
                    radio
                    label={c.label}
                    selected={draft.category === c.value}
                    onPress={() => setDraft({ ...draft, category: c.value })}
                  />
                ))}
              </View>
            </View>
            <View style={{ gap: 6 }}>
              <Text style={styles.label}>{f.place}</Text>
              <TextInput
                value={draft.place}
                onChangeText={(v) => setDraft({ ...draft, place: v })}
                maxLength={PLAN_PLACE_MAX}
                accessibilityLabel={f.place}
                accessibilityHint={f.placeHint}
                style={input('place')}
              />
              {hint('place', f.placeHint)}
            </View>
            <View style={{ gap: 6 }}>
              <Text style={styles.label}>{f.note}</Text>
              <TextInput
                value={draft.note}
                onChangeText={(v) => setDraft({ ...draft, note: v })}
                multiline
                maxLength={PLAN_NOTE_MAX}
                accessibilityLabel={f.note}
                style={[
                  ...input('note'),
                  { minHeight: 96, textAlignVertical: 'top', paddingTop: 12 },
                ]}
              />
              {hint(
                'note',
                format(f.counter, { count: [...draft.note].length, max: PLAN_NOTE_MAX }),
              )}
            </View>
            {formError ? <Notice tone="error" text={formError} /> : null}
            <Button label={busy ? f.saving : f.save} onPress={() => void save()} busy={busy} />
            <Button label={f.cancel} kind="plain" onPress={() => setDraft(null)} />
          </ScrollView>
        ) : null}
      </Modal>

      {/* Move to another day */}
      <Modal
        visible={moving !== null}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setMoving(null)}
      >
        {moving ? (
          <ScrollView contentContainerStyle={{ padding: 16, gap: 8 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <Text
                accessibilityRole="header"
                style={[textStyle.title3, { flex: 1, color: semantic.label }]}
              >
                {dp.moveTitle}
              </Text>
              <Button label={dp.close} kind="plain" onPress={() => setMoving(null)} />
            </View>
            {plan.dayOptions.map((o) => {
              const current = (moving.day === null ? 'none' : String(moving.day)) === o.value;
              return (
                <Pressable
                  key={o.value}
                  accessibilityRole="button"
                  accessibilityState={{ disabled: current }}
                  disabled={current}
                  onPress={() => {
                    const target = moving;
                    setMoving(null);
                    void act(() =>
                      session.plan.move(id, target.id, {
                        day: o.value === 'none' ? null : Number(o.value),
                      }),
                    );
                  }}
                  style={({ pressed }) => ({
                    minHeight: 48,
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 8,
                    paddingHorizontal: 12,
                    borderRadius: radii.control,
                    backgroundColor: pressed
                      ? semantic.tintSoft
                      : semantic.secondaryGroupedBackground,
                  })}
                >
                  <Text
                    style={[
                      textStyle.body,
                      { flexShrink: 1, color: current ? semantic.secondaryLabel : semantic.label },
                    ]}
                  >
                    {o.label}
                  </Text>
                  {current ? (
                    <Text style={[textStyle.footnote, { color: semantic.secondaryLabel }]}>
                      {dp.current}
                    </Text>
                  ) : null}
                </Pressable>
              );
            })}
          </ScrollView>
        ) : null}
      </Modal>
    </View>
  );
}
