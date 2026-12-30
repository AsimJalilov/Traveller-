import * as Sharing from 'expo-sharing';
import { File, Paths } from 'expo-file-system';
import { Stack, useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useMemo, useState, type ReactNode } from 'react';
import {
  Image,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Share,
  TextInput,
  View,
} from 'react-native';
import { Text } from '@/themed-text';
import { ApiError, errorMessageKey } from '@/api-core';
import { flagEmoji } from '@/deal-card';
import { useI18n } from '@/i18n';
import { countryName, format, formatDate, plural } from '@/i18n-core';
import { useSession } from '@/session';
import { colors, radii, semantic, textStyle, themed } from '@/theme';
import { CONTINENTS, type MapOptions, type MapSettings, type TravelMap } from '@/travel-map-api';
import {
  Button,
  Disclosure,
  ErrorState,
  ListRow,
  ListSection,
  Loading,
  MoreButton,
  SignInPrompt,
  Toggle,
  styles,
} from '@/ui';
import { WorldMap } from '@/world-map';

/** Folded search text: lower case, no marks (ə → e, ı → i). */
const fold = (s: string) =>
  s
    .toLocaleLowerCase('tr')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/ə/g, 'e')
    .replace(/ı/g, 'i');

/** Bottom sheet (Modal) with a title, a close button and scrolling content. */
function Sheet({
  open,
  title,
  onClose,
  closeLabel,
  children,
  footer,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  closeLabel: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <Modal visible={open} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={closeLabel}
        onPress={onClose}
        style={{ flex: 1, backgroundColor: 'rgba(15,23,42,0.4)' }}
      />
      <View
        accessibilityViewIsModal
        style={{
          maxHeight: '88%',
          backgroundColor: semantic.groupedBackground,
          borderTopLeftRadius: 20,
          borderTopRightRadius: 20,
          paddingBottom: 28,
        }}
      >
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 8,
            paddingHorizontal: 16,
            paddingTop: 14,
            paddingBottom: 8,
          }}
        >
          <Text accessibilityRole="header" style={[textStyle.headline, { flex: 1 }]}>
            {title}
          </Text>
          <Button label={closeLabel} kind="plain" onPress={onClose} />
        </View>
        <ScrollView
          contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 12, gap: 14 }}
          keyboardShouldPersistTaps="handled"
        >
          {children}
        </ScrollView>
        {footer ? <View style={{ paddingHorizontal: 16, gap: 8 }}>{footer}</View> : null}
      </View>
    </Modal>
  );
}

type SheetName = 'picker' | 'days' | 'visibility' | 'card' | 'clear' | 'newLink' | null;

/** Səyahət xəritəm: own map, counts, list of countries, share card and visibility. */
export default function TravelMapScreen() {
  const { t, locale } = useI18n();
  const tm = t.travelMap;
  const session = useSession();
  const router = useRouter();
  const [data, setData] = useState<TravelMap | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sheet, setSheet] = useState<SheetName>(null);
  const [busy, setBusy] = useState(false);
  const [sheetError, setSheetError] = useState<string | null>(null);
  // Picker
  const [q, setQ] = useState('');
  const [ticked, setTicked] = useState<Set<string>>(new Set());
  // Days
  const [daysFor, setDaysFor] = useState<string | null>(null);
  const [daysText, setDaysText] = useState('');
  // Visibility + card
  const [visibility, setVisibility] = useState<'private' | 'public'>('private');
  const [options, setOptions] = useState<MapOptions>({
    days: true,
    visaFree: true,
    names: false,
    name: false,
  });
  const [cardFormat, setCardFormat] = useState<'story' | 'square'>('story');
  const [preview, setPreview] = useState<{ uri: string; headers: Record<string, string> } | null>(
    null,
  );
  const [extendBy, setExtendBy] = useState<Record<string, number>>({});

  const load = useCallback(async () => {
    if (!session.me) return;
    setError(null);
    try {
      setData(await session.travelMap.get(locale));
    } catch (e) {
      setError(
        e instanceof ApiError && e.status === 404
          ? tm.errors.load
          : t.mobile.common[errorMessageKey(e) ?? 'networkError'],
      );
    }
  }, [session.me, session.travelMap, locale, t, tm]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const errorText = (e: unknown) => {
    const code = e instanceof ApiError ? e.code : 'generic';
    return (tm.errors as Record<string, string>)[code] ?? tm.errors.generic;
  };

  const run = async (fn: () => Promise<unknown>, close = true) => {
    setBusy(true);
    setSheetError(null);
    try {
      await fn();
      if (close) setSheet(null);
      await load();
    } catch (e) {
      setSheetError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const name = useCallback((code: string) => countryName(locale, code), [locale]);
  const pickerRows = useMemo(
    () =>
      (data?.countries ?? [])
        .map((c) => ({ ...c, name: name(c.code) }))
        .sort((a, b) => a.name.localeCompare(b.name, locale)),
    [data, name, locale],
  );

  if (!session.me) return <SignInPrompt />;
  if (session.config && session.config.travelMapEnabled === false)
    return <ErrorState message={tm.errors.load} onRetry={() => router.back()} />;
  if (error && !data) return <ErrorState message={error} onRetry={() => void load()} />;
  if (!data) return <Loading />;

  const s = data.stats;
  const marked = new Set(data.visited.map((v) => v.code));
  const passportName = data.passport ? name(data.passport) : null;
  const visaLine =
    s.visaFree && passportName
      ? format(tm.card.visaFreeLine, {
          passport: passportName,
          seen: s.visaFree.seen,
          total: s.visaFree.total,
        })
      : null;
  const hasName = !!session.me.displayName?.trim();
  const settings: MapSettings = data.settings;
  const rows = data.visited
    .map((v) => ({ ...v, name: name(v.code) }))
    .sort((a, b) => a.name.localeCompare(b.name, locale));

  const openPicker = () => {
    setTicked(new Set(marked));
    setQ('');
    setSheetError(null);
    setSheet('picker');
  };
  const openDays = (code: string, days: number | null) => {
    setDaysFor(code);
    setDaysText(days === null ? '' : String(days));
    setSheetError(null);
    setSheet('days');
  };
  const openSettings = (which: 'visibility' | 'card') => {
    setVisibility(settings.visibility);
    setOptions(settings.options);
    setSheetError(null);
    setPreview(null);
    setSheet(which);
  };
  const add = [...ticked].filter((c) => !marked.has(c));
  const remove = [...marked].filter((c) => !ticked.has(c));
  const changes = add.length + remove.length;

  const loadPreview = async (f: 'story' | 'square', o: MapOptions) => {
    setPreview({
      uri: session.travelMap.cardUrl(f, o, locale),
      headers: await session.travelMap.authHeaders(),
    });
  };

  const shareCard = async () => {
    setBusy(true);
    setSheetError(null);
    try {
      const url = session.travelMap.cardUrl(cardFormat, options, locale);
      const headers = await session.travelMap.authHeaders();
      if (Platform.OS === 'web' || !(await Sharing.isAvailableAsync())) {
        await Linking.openURL(url);
        return;
      }
      const target = new File(Paths.cache, 'travel-map.png');
      const file = await File.downloadFileAsync(url, target, { headers, idempotent: true });
      await Sharing.shareAsync(file.uri, {
        mimeType: 'image/png',
        UTI: 'public.png',
        dialogTitle: tm.card.title,
      });
      // The chosen switches become the saved defaults.
      void session.travelMap.settings(locale, { options }).catch(() => undefined);
      setSheet(null);
    } catch (e) {
      setSheetError(
        e instanceof Error && /429/.test(e.message) ? tm.errors.rate_limited : errorText(e),
      );
    } finally {
      setBusy(false);
    }
  };

  const answer = (tripId: string, a: 'add' | 'dismiss' | 'extend') =>
    run(async () => {
      const r = await session.travelMap.answerTrip(tripId, a);
      if (r.status === 'already_marked') setExtendBy((p) => ({ ...p, [tripId]: r.extendBy }));
    }, false);

  const optionSwitches = (
    <ListSection>
      <View style={{ paddingHorizontal: 16 }}>
        <Toggle
          variant="switch"
          label={tm.options.days}
          value={options.days}
          onChange={(v) => setOptions({ ...options, days: v })}
        />
      </View>
      {visaLine ? (
        <View style={{ paddingHorizontal: 16 }}>
          <Toggle
            variant="switch"
            label={tm.options.visaFree}
            description={visaLine}
            value={options.visaFree}
            onChange={(v) => setOptions({ ...options, visaFree: v })}
          />
        </View>
      ) : null}
      <View style={{ paddingHorizontal: 16 }}>
        <Toggle
          variant="switch"
          label={tm.options.names}
          value={options.names}
          onChange={(v) => setOptions({ ...options, names: v })}
        />
      </View>
      <View style={{ paddingHorizontal: 16 }}>
        <Toggle
          variant="switch"
          label={tm.options.name}
          description={hasName ? undefined : tm.options.noName}
          disabled={!hasName}
          value={hasName && options.name}
          onChange={(v) => setOptions({ ...options, name: v })}
        />
      </View>
    </ListSection>
  );

  const segmented = <T extends string>(
    label: string,
    value: T,
    items: { value: T; label: string }[],
    onChange: (v: T) => void,
  ) => (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
      style={{
        flexDirection: 'row',
        backgroundColor: colors.subtle,
        borderRadius: radii.control,
        padding: 2,
      }}
    >
      {items.map((i) => {
        const on = i.value === value;
        return (
          <Pressable
            key={i.value}
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
            onPress={() => onChange(i.value)}
            style={{
              flex: 1,
              minHeight: 44,
              alignItems: 'center',
              justifyContent: 'center',
              borderRadius: radii.control - 2,
              backgroundColor: on ? semantic.secondaryGroupedBackground : 'transparent',
            }}
          >
            <Text style={[textStyle.subhead, { fontWeight: on ? '600' : '400' }]}>{i.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );

  const stat = (value: string, label: string) => (
    <View style={{ flex: 1, alignItems: 'center', paddingVertical: 14, gap: 2 }}>
      <Text style={[textStyle.title2, { color: semantic.label }]}>{value}</Text>
      <Text style={[textStyle.footnote, { color: semantic.secondaryLabel, textAlign: 'center' }]}>
        {label}
      </Text>
    </View>
  );

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={{ padding: 16, gap: 20 }}
    >
      <Stack.Screen
        options={{
          title: tm.title,
          headerRight: () => (
            <MoreButton
              label={tm.menu.label}
              actions={[
                { label: tm.menu.card, onPress: () => openSettings('card') },
                { label: tm.menu.visibility, onPress: () => openSettings('visibility') },
                ...(s.countries > 0
                  ? [
                      {
                        label: tm.menu.clearAll,
                        onPress: () => setSheet('clear'),
                        destructive: true,
                      },
                    ]
                  : []),
              ]}
            />
          ),
        }}
      />

      <ListSection>
        <ListRow
          title={tm.visibility.row}
          subtitle={settings.visibility === 'public' ? tm.visibility.publicSubtitle : undefined}
          value={settings.visibility === 'public' ? tm.visibility.public : tm.visibility.private}
          onPress={() => openSettings('visibility')}
        />
      </ListSection>

      <View
        accessible
        accessibilityLabel={tm.stats.label}
        style={{
          flexDirection: 'row',
          backgroundColor: semantic.secondaryGroupedBackground,
          borderRadius: radii.group,
          borderCurve: 'continuous',
        }}
      >
        {stat(String(s.countries), plural(locale, tm.stats.countries, s.countries))}
        {stat(String(s.days), plural(locale, tm.stats.days, s.days))}
        {s.visaFree
          ? stat(
              format(tm.stats.seenOf, { seen: s.visaFree.seen, total: s.visaFree.total }),
              tm.stats.visaFree,
            )
          : null}
      </View>
      {!s.visaFree ? (
        <Button
          label={tm.stats.pickPassport}
          kind="plain"
          onPress={() => router.push('/profile')}
        />
      ) : null}
      {s.easyEntry || s.daysMissing > 0 ? (
        <View style={{ gap: 2, paddingHorizontal: 4, marginTop: -10 }}>
          {s.easyEntry ? (
            <Text style={[textStyle.footnote, { color: semantic.secondaryLabel }]}>
              {format(tm.stats.easyEntry, { seen: s.easyEntry.seen, total: s.easyEntry.total })}
            </Text>
          ) : null}
          {s.daysMissing > 0 ? (
            <Text style={[textStyle.footnote, { color: semantic.secondaryLabel }]}>
              {plural(locale, tm.stats.daysMissing, s.daysMissing)}
            </Text>
          ) : null}
        </View>
      ) : null}

      <View
        style={{
          backgroundColor: semantic.secondaryGroupedBackground,
          borderRadius: radii.group,
          borderCurve: 'continuous',
          padding: 10,
          gap: 8,
        }}
      >
        <WorldMap visited={marked} home={data.passport} />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14 }}>
          <Legend color={semantic.tint} label={tm.map.legendVisited} />
          {data.passport ? <Legend color={colors.muted} label={tm.map.legendHome} /> : null}
        </View>
        {data.notOnMap.length > 0 ? (
          <Text style={[textStyle.footnote, { color: semantic.secondaryLabel }]}>
            {format(tm.map.notOnMap, { list: data.notOnMap.map(name).join(', ') })}
          </Text>
        ) : null}
      </View>

      {s.countries === 0 ? (
        <Text style={[textStyle.body, { color: semantic.secondaryLabel, textAlign: 'center' }]}>
          {tm.empty}
        </Text>
      ) : null}
      <Button label={tm.add} onPress={openPicker} />

      {rows.length > 0 ? (
        <ListSection title={tm.mine.title}>
          {rows.map((r) => (
            <View key={r.code} style={rowStyle}>
              <Text style={{ fontSize: 28 }} accessibilityElementsHidden>
                {flagEmoji(r.code)}
              </Text>
              <Text style={[textStyle.body, { flex: 1 }]}>{r.name}</Text>
              {r.days !== null ? (
                <Text style={[textStyle.body, { color: semantic.secondaryLabel }]}>
                  {plural(locale, tm.stats.daysCount, r.days)}
                </Text>
              ) : (
                <Button
                  label={tm.mine.addDays}
                  kind="plain"
                  onPress={() => openDays(r.code, null)}
                />
              )}
              <MoreButton
                label={format(t.common.moreActionsFor, { name: r.name })}
                actions={[
                  { label: tm.mine.changeDays, onPress: () => openDays(r.code, r.days) },
                  {
                    label: tm.mine.remove,
                    destructive: true,
                    onPress: () => void run(() => session.travelMap.remove(r.code), false),
                  },
                ]}
              />
            </View>
          ))}
        </ListSection>
      ) : null}

      {data.suggestions.length > 0 ? (
        <ListSection title={tm.trips.title}>
          {data.suggestions.map((sg) => {
            const more = extendBy[sg.tripId] ?? (sg.kind === 'extend' ? sg.days : null);
            const title =
              sg.kind === 'add'
                ? format(tm.trips.row, {
                    country: name(sg.code),
                    month: formatDate(locale, sg.startDate),
                  })
                : format(tm.trips.already, { country: name(sg.code) });
            return (
              <View key={sg.tripId} style={{ padding: 16, gap: 8 }}>
                <Text style={textStyle.body}>{`${flagEmoji(sg.code)}  ${title}`}</Text>
                <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                  <Button
                    kind="tinted"
                    busy={busy}
                    label={more !== null ? format(tm.trips.extend, { n: more }) : tm.trips.add}
                    onPress={() => void answer(sg.tripId, more !== null ? 'extend' : 'add')}
                  />
                  <Button
                    kind="plain"
                    label={tm.trips.dismiss}
                    onPress={() => void answer(sg.tripId, 'dismiss')}
                  />
                </View>
              </View>
            );
          })}
        </ListSection>
      ) : null}

      {s.regions.length > 0 ? (
        <Disclosure
          standalone
          title={tm.regions.title}
          value={plural(locale, tm.regions.count, s.regions.length)}
        >
          {s.regions.map((r) => (
            <View key={r.region} style={{ gap: 4 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Text style={textStyle.body}>{tm.regions[r.region]}</Text>
                <Text style={[textStyle.body, { color: semantic.secondaryLabel }]}>
                  {format(tm.stats.seenOf, { seen: r.seen, total: r.total })}
                </Text>
              </View>
              <View
                accessibilityElementsHidden
                style={{ height: 6, borderRadius: 3, backgroundColor: colors.subtle }}
              >
                <View
                  style={{
                    height: 6,
                    borderRadius: 3,
                    backgroundColor: semantic.tint,
                    width: `${r.total ? Math.round((r.seen / r.total) * 100) : 0}%`,
                  }}
                />
              </View>
            </View>
          ))}
        </Disclosure>
      ) : null}

      {s.nextVisaFree.length > 0 && passportName ? (
        <ListSection
          title={tm.next.title}
          footer={format(tm.next.footnote, { passport: passportName })}
        >
          {s.nextVisaFree.map((n) => (
            <ListRow
              key={n.code}
              title={`${flagEmoji(n.code)}  ${name(n.code)}`}
              onPress={() => router.push({ pathname: '/country/[slug]', params: { slug: n.slug } })}
            />
          ))}
        </ListSection>
      ) : null}

      {/* Picker */}
      <Sheet
        open={sheet === 'picker'}
        title={tm.picker.title}
        onClose={() => setSheet(null)}
        closeLabel={t.common.close}
        footer={
          <>
            {sheetError ? <Text style={errStyle}>{sheetError}</Text> : null}
            <Button
              label={changes > 0 ? format(tm.picker.saveCount, { n: changes }) : tm.picker.save}
              disabled={changes === 0}
              busy={busy}
              onPress={() => void run(() => session.travelMap.save(add, remove))}
            />
          </>
        }
      >
        <TextInput
          value={q}
          onChangeText={setQ}
          placeholder={tm.picker.search}
          placeholderTextColor={colors.muted}
          accessibilityLabel={tm.picker.search}
          style={styles.input}
          autoCorrect={false}
        />
        {CONTINENTS.map((region) => {
          const needle = fold(q.trim());
          const list = pickerRows.filter(
            (c) => c.region === region && (!needle || fold(c.name).includes(needle)),
          );
          if (!list.length) return null;
          return (
            <ListSection key={region} title={tm.regions[region]}>
              {list.map((c) => (
                <View key={c.code} style={{ paddingHorizontal: 16, opacity: c.home ? 0.6 : 1 }}>
                  <Toggle
                    label={`${flagEmoji(c.code)}  ${c.name}`}
                    description={c.home ? tm.picker.home : undefined}
                    disabled={c.home}
                    value={!c.home && ticked.has(c.code)}
                    onChange={(v) => {
                      const next = new Set(ticked);
                      if (v) next.add(c.code);
                      else next.delete(c.code);
                      setTicked(next);
                    }}
                  />
                </View>
              ))}
            </ListSection>
          );
        })}
      </Sheet>

      {/* Days */}
      <Sheet
        open={sheet === 'days'}
        title={format(tm.days.title, { country: daysFor ? name(daysFor) : '' })}
        onClose={() => setSheet(null)}
        closeLabel={t.common.close}
      >
        <Text style={styles.label}>{tm.days.label}</Text>
        <TextInput
          value={daysText}
          onChangeText={setDaysText}
          keyboardType="number-pad"
          accessibilityLabel={tm.days.label}
          accessibilityHint={tm.days.hint}
          style={styles.input}
          maxLength={4}
        />
        <Text style={[textStyle.footnote, { color: semantic.secondaryLabel }]}>{tm.days.hint}</Text>
        {sheetError ? <Text style={errStyle}>{sheetError}</Text> : null}
        <Button
          label={tm.days.save}
          busy={busy}
          onPress={() => {
            const text = daysText.trim();
            const n = text === '' ? null : Number(text);
            if (n !== null && (!Number.isInteger(n) || n < 1 || n > 3650)) {
              setSheetError(tm.days.error);
              return;
            }
            if (daysFor) void run(() => session.travelMap.setDays(daysFor, n));
          }}
        />
        {daysText !== '' ? (
          <Button
            label={tm.days.clear}
            kind="plain"
            onPress={() => daysFor && void run(() => session.travelMap.setDays(daysFor, null))}
          />
        ) : null}
      </Sheet>

      {/* Visibility */}
      <Sheet
        open={sheet === 'visibility'}
        title={tm.visibility.title}
        onClose={() => setSheet(null)}
        closeLabel={t.common.close}
        footer={
          <>
            {sheetError ? <Text style={errStyle}>{sheetError}</Text> : null}
            <Button
              label={tm.visibility.save}
              busy={busy}
              onPress={() =>
                void run(() => session.travelMap.settings(locale, { visibility, options }))
              }
            />
          </>
        }
      >
        {segmented(
          tm.visibility.title,
          visibility,
          [
            { value: 'private', label: tm.visibility.private },
            { value: 'public', label: tm.visibility.public },
          ],
          setVisibility,
        )}
        <Text style={textStyle.body}>
          {visibility === 'public' ? tm.visibility.publicBody : tm.visibility.privateBody}
        </Text>
        <Text style={[textStyle.footnote, { color: semantic.secondaryLabel }]}>
          {tm.visibility.shown}
        </Text>
        {optionSwitches}
        {settings.visibility === 'public' && settings.publicUrl ? (
          <ListSection title={tm.visibility.link}>
            <View style={{ padding: 16, gap: 10 }}>
              <Text selectable style={[textStyle.subhead, { color: semantic.secondaryLabel }]}>
                {settings.publicUrl}
              </Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                <Button
                  label={tm.visibility.share}
                  kind="tinted"
                  onPress={() =>
                    settings.publicUrl &&
                    void Share.share({ message: settings.publicUrl, url: settings.publicUrl })
                  }
                />
                <Button
                  label={tm.visibility.newLink}
                  kind="plain"
                  onPress={() => setSheet('newLink')}
                />
              </View>
            </View>
          </ListSection>
        ) : null}
        <Text style={[textStyle.footnote, { color: semantic.secondaryLabel }]}>
          {tm.visibility.previews}
        </Text>
      </Sheet>

      {/* Card */}
      <Sheet
        open={sheet === 'card'}
        title={tm.card.title}
        onClose={() => setSheet(null)}
        closeLabel={t.common.close}
        footer={
          <>
            {sheetError ? <Text style={errStyle}>{sheetError}</Text> : null}
            <Button label={tm.card.share} busy={busy} onPress={() => void shareCard()} />
          </>
        }
      >
        {segmented(
          tm.card.format,
          cardFormat,
          [
            { value: 'story', label: tm.card.story },
            { value: 'square', label: tm.card.square },
          ],
          (f) => {
            setCardFormat(f);
            setPreview(null);
          },
        )}
        {optionSwitches}
        {preview ? (
          <Image
            source={preview}
            accessibilityLabel={tm.card.preview}
            resizeMode="contain"
            style={{
              width: '100%',
              aspectRatio: cardFormat === 'story' ? 9 / 16 : 1,
              maxHeight: 420,
              borderRadius: radii.group,
              backgroundColor: colors.subtle,
            }}
          />
        ) : (
          <Button
            label={tm.card.preview}
            kind="tinted"
            onPress={() => void loadPreview(cardFormat, options)}
          />
        )}
      </Sheet>

      {/* Confirmations */}
      <Sheet
        open={sheet === 'clear'}
        title={tm.clear.title}
        onClose={() => setSheet(null)}
        closeLabel={t.common.close}
      >
        <Text style={textStyle.body}>{plural(locale, tm.clear.body, s.countries)}</Text>
        <Button
          label={tm.clear.confirm}
          kind="destructive"
          busy={busy}
          onPress={() => void run(() => session.travelMap.clearAll())}
        />
        <Button label={tm.clear.cancel} kind="plain" onPress={() => setSheet(null)} />
      </Sheet>
      <Sheet
        open={sheet === 'newLink'}
        title={tm.visibility.newLink}
        onClose={() => setSheet('visibility')}
        closeLabel={t.common.close}
      >
        <Text style={textStyle.body}>{tm.visibility.newLinkConfirm}</Text>
        <Button
          label={tm.visibility.newLink}
          kind="destructive"
          busy={busy}
          onPress={() => void run(() => session.travelMap.newLink(locale))}
        />
        <Button label={tm.clear.cancel} kind="plain" onPress={() => setSheet('visibility')} />
      </Sheet>
    </ScrollView>
  );
}

function Legend({ color, label }: { color: string; label: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <View style={{ width: 12, height: 12, borderRadius: 3, backgroundColor: color }} />
      <Text style={[textStyle.footnote, { color: semantic.secondaryLabel }]}>{label}</Text>
    </View>
  );
}

const rowStyle = {
  flexDirection: 'row' as const,
  alignItems: 'center' as const,
  gap: 10,
  minHeight: 52,
  paddingLeft: 16,
  paddingRight: 8,
  paddingVertical: 4,
};
const errStyle = themed(() => ({ color: semantic.destructive, fontSize: 13 }));
