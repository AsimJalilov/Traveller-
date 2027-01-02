import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  TextInput,
  View,
  type StyleProp,
  type TextStyle,
} from 'react-native';
import { Text } from '@/themed-text';
import { useI18n } from '@/i18n';
import { format } from '@/i18n-core';
import { useSession } from '@/session';
import { colors, semantic, textStyle } from '@/theme';

interface Hit {
  iata: string;
  name: string;
  city: string;
}
interface Group {
  city: string;
  country: string;
  countryName?: string;
  airports: Hit[];
}

/**
 * Airport picker (app): type a city, airport or country ("Bakı", "Casablanca", "istanbul")
 * and tap an airport; a city with several airports lists them all under the city.
 * `onChange` gets the 3-letter code — the best match until the user taps one.
 */
export function AirportInput({
  value,
  onChange,
  label,
  hint,
  style,
}: {
  value: string;
  onChange: (code: string) => void;
  label: string;
  hint?: string;
  style?: StyleProp<TextStyle>;
}) {
  const { t, locale } = useI18n();
  const f = t.airportField;
  const { api } = useSession();
  const [text, setText] = useState(value);
  const [picked, setPicked] = useState(!!value);
  const [groups, setGroups] = useState<Group[]>([]);
  const [loading, setLoading] = useState(false);
  const change = useRef(onChange);
  useEffect(() => {
    change.current = onChange;
  });

  // Show "Bakı (GYD)" for a stored code.
  useEffect(() => {
    if (!/^[A-Z]{3}$/.test(value)) return;
    let live = true;
    api
      .raw<{ groups: Group[] }>(`/airports/search?${new URLSearchParams({ q: value, locale })}`)
      .then(({ groups: gs }) => {
        const hit = gs.flatMap((g) => g.airports).find((a) => a.iata === value);
        if (live && hit) setText((cur) => (cur === value ? `${hit.city} (${hit.iata})` : cur));
      })
      .catch(() => {});
    return () => {
      live = false;
    };
    // Only for the first value; later values come from this field.
  }, []);

  useEffect(() => {
    const q = text.trim();
    if (picked || q.length < 2) return;
    let live = true;
    const timer = setTimeout(async () => {
      try {
        const res = await api.raw<{ groups: Group[] }>(
          `/airports/search?${new URLSearchParams({ q, locale })}`,
        );
        if (!live) return;
        setGroups(res.groups);
        const first = res.groups[0]?.airports[0]?.iata;
        change.current(first ?? q.toUpperCase().slice(0, 3));
      } catch {
        /* offline: keep what was typed */
      } finally {
        if (live) setLoading(false);
      }
    }, 250);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [text, picked, api, locale]);

  function pick(a: Hit) {
    setPicked(true);
    setText(`${a.city} (${a.iata})`);
    setGroups([]);
    change.current(a.iata);
  }

  const showList = !picked && text.trim().length >= 2;

  return (
    <View>
      <TextInput
        value={text}
        onChangeText={(v) => {
          setPicked(false);
          setLoading(true);
          setText(v);
        }}
        onFocus={() => {
          if (picked) setText('');
          if (picked) setPicked(false);
        }}
        placeholder={f.placeholder}
        placeholderTextColor={colors.muted}
        autoCorrect={false}
        autoCapitalize="words"
        maxLength={60}
        accessibilityLabel={label}
        accessibilityHint={hint ?? f.hint}
        style={style}
      />
      {showList ? (
        <View
          style={{
            marginTop: 6,
            borderRadius: 12,
            borderWidth: 1,
            borderColor: semantic.separator,
            backgroundColor: semantic.secondaryGroupedBackground,
            paddingVertical: 4,
          }}
        >
          {loading && groups.length === 0 ? (
            <View style={{ padding: 12 }}>
              <ActivityIndicator accessibilityLabel={f.searching} />
            </View>
          ) : groups.length === 0 ? (
            <Text style={[textStyle.footnote, { padding: 12, color: semantic.secondaryLabel }]}>
              {f.noResults}
            </Text>
          ) : (
            groups.map((g) => (
              <View key={`${g.city}-${g.country}`}>
                <Text
                  style={[
                    textStyle.footnote,
                    { paddingHorizontal: 12, paddingTop: 8, color: semantic.secondaryLabel },
                  ]}
                >
                  {g.city}
                  {g.countryName ? `, ${g.countryName}` : ''}
                  {g.airports.length > 1
                    ? ` · ${format(f.allAirports, { count: g.airports.length })}`
                    : ''}
                </Text>
                {g.airports.map((a) => (
                  <Pressable
                    key={a.iata}
                    onPress={() => pick(a)}
                    accessibilityRole="button"
                    accessibilityLabel={`${a.city}, ${a.name}, ${a.iata}`}
                    style={({ pressed }) => ({
                      minHeight: 44,
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 12,
                      paddingHorizontal: 12,
                      opacity: pressed ? 0.6 : 1,
                    })}
                  >
                    <Text style={{ width: 40, fontWeight: '600', color: colors.brand }}>
                      {a.iata}
                    </Text>
                    <Text style={{ flex: 1 }} numberOfLines={2}>
                      {a.name}
                    </Text>
                  </Pressable>
                ))}
              </View>
            ))
          )}
        </View>
      ) : null}
    </View>
  );
}
