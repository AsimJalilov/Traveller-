import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Linking, View } from 'react-native';
import { errorMessageKey, saveTrip, type NewTrip } from './api-core';
import { useI18n } from './i18n';
import { format } from './i18n-core';
import { useSession } from './session';
import { Button, Notice } from './ui';

/**
 * The save action behind "Save trip" (button or a "…" action): saved → opens the trip screen;
 * signed out → sign-in; plan limit / error → `notice` to render under the card's actions.
 */
export function useSaveTrip(trip: NewTrip) {
  const { t, locale } = useI18n();
  const session = useSession();
  const router = useRouter();
  const tr = t.trips;
  const [busy, setBusy] = useState(false);
  const [state, setState] = useState<
    | { kind: 'idle' }
    | { kind: 'limit'; limit: number; premium: boolean }
    | { kind: 'error'; text: string }
  >({ kind: 'idle' });

  const save = async () => {
    if (!session.me) {
      router.push('/sign-in');
      return;
    }
    setBusy(true);
    setState({ kind: 'idle' });
    const r = await saveTrip(
      session.more.createTrip,
      trip,
      async () => (await session.more.trips(locale)).usage,
    );
    setBusy(false);
    if (r.status === 'saved') router.push({ pathname: '/trips/[id]', params: { id: r.id } });
    else if (r.status === 'limit') setState({ kind: 'limit', limit: r.limit, premium: r.premium });
    else {
      const key = errorMessageKey(r.error);
      setState({ kind: 'error', text: key ? t.mobile.common[key] : tr.saveError });
    }
  };

  const notice =
    state.kind === 'limit' ? (
      <View style={{ gap: 8 }}>
        <Notice
          text={format(state.premium ? tr.limitReachedPremium : tr.limitReached, {
            n: state.limit,
          })}
        />
        {!state.premium ? (
          <Button
            label={tr.seePremium}
            onPress={() => void Linking.openURL(session.webUrl('/premium', locale))}
          />
        ) : null}
        <Button label={tr.seeTrips} kind="secondary" onPress={() => router.push('/trips')} />
      </View>
    ) : state.kind === 'error' ? (
      <Notice text={state.text} tone="error" />
    ) : null;

  return { save, busy, notice, signedIn: !!session.me };
}

/**
 * "Save trip" (calculator): saved → opens the trip screen; limit reached → the plan text with
 * Premium (website) and "My trips"; signed out → sign-in.
 */
export function SaveTripButton({ trip, label }: { trip: NewTrip; label?: string }) {
  const { t } = useI18n();
  const router = useRouter();
  const tr = t.trips;
  const { save, busy, notice, signedIn } = useSaveTrip(trip);

  if (!signedIn)
    return (
      <Button label={tr.signInToSave} kind="secondary" onPress={() => router.push('/sign-in')} />
    );

  return (
    <View style={{ gap: 8 }}>
      <Button label={label ?? tr.save} kind="secondary" busy={busy} onPress={() => void save()} />
      {notice}
    </View>
  );
}
