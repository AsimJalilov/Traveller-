import { useState } from 'react';
import { View } from 'react-native';
import { useI18n } from './i18n';
import { plural } from './i18n-core';
import { useSession } from './session';
import { Text } from './themed-text';
import { semantic, textStyle } from './theme';
import { ListSection, Notice, Toggle } from './ui';

/**
 * "Bu ölkədə olmusunuz?" on the country screen (signed in, feature on, not the home country;
 * the server leaves `travelMap` null otherwise). Days are edited on the map screen.
 */
export function TravelMapToggle({
  code,
  initial,
}: {
  code: string;
  initial: { visited: boolean; days: number | null };
}) {
  const { t, locale } = useI18n();
  const tm = t.travelMap;
  const session = useSession();
  const [on, setOn] = useState(initial.visited);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const change = async (next: boolean) => {
    setBusy(true);
    setError(null);
    try {
      if (next) await session.travelMap.save([code], [], 'country_page');
      else await session.travelMap.remove(code);
      setOn(next);
    } catch {
      setError(tm.errors.generic);
    } finally {
      setBusy(false);
    }
  };
  return (
    <ListSection>
      <View style={{ paddingHorizontal: 16, paddingVertical: 4, gap: 2 }}>
        <Text style={[textStyle.subhead, { color: semantic.secondaryLabel, paddingTop: 8 }]}>
          {tm.country.question}
        </Text>
        <Toggle
          variant="switch"
          label={tm.country.been}
          description={
            on && initial.days ? plural(locale, tm.stats.daysCount, initial.days) : undefined
          }
          value={on}
          disabled={busy}
          onChange={(v) => void change(v)}
        />
        {error ? <Notice tone="error" text={error} /> : null}
      </View>
    </ListSection>
  );
}
