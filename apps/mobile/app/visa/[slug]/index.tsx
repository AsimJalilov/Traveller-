import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Linking, ScrollView, View } from 'react-native';
import { Text } from '@/themed-text';
import {
  ApiError,
  errorMessageKey,
  type Checklist,
  type VisaApplicationItem,
  type VisaGuideResult,
} from '@/api-core';
import { GuideSections, TrackerCard } from '@/visa-guide-ui';
import { useI18n } from '@/i18n';
import { format, plural } from '@/i18n-core';
import { useSession } from '@/session';
import { colors } from '@/theme';
import { Button, Card, ErrorState, Loading, Notice, Toggle, styles } from '@/ui';

export default function ChecklistScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const { t, locale } = useI18n();
  const session = useSession();
  const router = useRouter();
  const [data, setData] = useState<Checklist | null>(null);
  const [guide, setGuide] = useState<VisaGuideResult | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [app, setApp] = useState<VisaApplicationItem | null>(null);
  const [apps, setApps] = useState({ active: 0, max: 10 });
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      // A destination may have a published guide without its own checklist (404), or the other way.
      const [c, g] = await Promise.all([
        session.features.checklist(slug, session.passport, locale).catch((e: unknown) => {
          if (e instanceof ApiError && e.status === 404) return null;
          throw e;
        }),
        session.guide.guide(slug, locale, session.passport).catch(() => null),
      ]);
      setData(c);
      setGuide(g);
      setChecked(new Set([...(c?.checked ?? []), ...(g?.sharedChecklist?.checked ?? [])]));
      if (session.me && g) {
        const list = await session.guide.applications().catch(() => null);
        if (list) {
          setApps({ active: list.active, max: list.maxActive });
          setApp(
            list.items.find(
              (a) => a.destinationCode === g.destinationCode && a.decision === 'pending',
            ) ??
              list.items.find((a) => a.destinationCode === g.destinationCode) ??
              null,
          );
        }
      }
      setLoaded(true);
    } catch (e) {
      setError(t.mobile.common[errorMessageKey(e) ?? 'networkError']);
    }
  }, [session.features, session.guide, session.me, session.passport, slug, locale, t]);

  useEffect(() => {
    void load();
  }, [load]);

  if (error) return <ErrorState message={error} onRetry={() => void load()} />;
  if (!loaded) return <Loading />;
  // A guide row (published or being prepared) or an own application keeps the page open even
  // without a checklist, so the tracker and the official links stay reachable.
  if (!data && !guide?.guide && !guide?.preparing && !app) {
    return <ErrorState message={t.visa.indexEmpty} onRetry={() => void load()} />;
  }

  const toggle = async (id: string, value: boolean) => {
    const next = new Set(checked);
    if (value) next.add(id);
    else next.delete(id);
    setChecked(next);
    setSaveError(false);
    if (!session.me) return; // guests: kept on screen only
    try {
      await session.features.tick(id, value);
    } catch {
      setChecked(checked); // roll back
      setSaveError(true);
    }
  };

  const g = t.visaGuide;
  const name = data?.name ?? guide?.name ?? '';
  const flag = data?.flag ?? guide?.flag ?? '';
  const visaFree = data?.visaType === 'visa_free';
  // Published guide documents replace the checklist (read-only, with a source link each).
  const guideDocs = guide?.guide?.documents ?? [];
  const items =
    guideDocs.length > 0 ? [] : [...(guide?.sharedChecklist?.items ?? []), ...(data?.items ?? [])];
  const requiredLeft = items.filter((i) => i.required && !checked.has(i.id)).length;
  const update = async (patch: Parameters<typeof session.guide.updateApplication>[1]) => {
    if (!app) return;
    setApp(await session.guide.updateApplication(app.id, patch));
  };

  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 14 }}>
      <Stack.Screen options={{ title: name }} />
      <Text style={styles.h1} accessibilityRole="header">
        {`${flag} ${guide?.guide ? guide.title : name}`}
      </Text>
      {guide?.guide?.illustrative ? <Notice text={g.illustrative} /> : null}
      {guide?.guide ? (
        <View style={{ gap: 6 }}>
          <Text style={styles.muted}>{g.disclaimer}</Text>
          {guide.guide.sources[0] ? (
            <Button
              kind="secondary"
              label={g.officialSource}
              onPress={() => void Linking.openURL(guide.guide?.sources[0] ?? '')}
            />
          ) : null}
        </View>
      ) : null}
      {guide?.preparing ? (
        <View style={{ gap: 6 }}>
          <Notice text={data ? g.preparingList : g.preparing} />
          {guide.officialUrl ? (
            <Button
              kind="secondary"
              label={g.officialPage}
              onPress={() => void Linking.openURL(guide.officialUrl ?? '')}
            />
          ) : null}
        </View>
      ) : null}
      {data?.intro ? <Text style={styles.muted}>{data.intro}</Text> : null}

      {guide && !visaFree ? (
        <TrackerCard
          app={app}
          active={apps.active}
          maxActive={apps.max}
          signedIn={!!session.me}
          appointmentUrl={data?.appointmentUrl ?? guide.guide?.officialApplyUrl ?? null}
          onSignIn={() => router.push('/sign-in')}
          onOpenList={() => router.push('/visa/applications')}
          onStart={async () => {
            const a = await session.guide.startApplication(guide.destinationCode);
            setApp(a);
            if (!a.existing) setApps((x) => ({ ...x, active: x.active + 1 }));
          }}
          onUpdate={update}
          onDelete={async () => {
            if (!app) return;
            await session.guide.deleteApplication(app.id);
            if (app.decision === 'pending') setApps((x) => ({ ...x, active: x.active - 1 }));
            setApp(null);
          }}
          onWeekly={() =>
            router.push({
              pathname: '/reminders/new',
              params: { destination: guide.destinationCode },
            })
          }
        />
      ) : null}

      {guideDocs.length > 0
        ? (['official', 'practical'] as const).map((kind) => {
            const docs = guideDocs.filter((d) => (d.kind ?? 'official') === kind);
            if (docs.length === 0) return null;
            const practical = kind === 'practical';
            const labelled = guideDocs.some((d) => d.kind === 'practical');
            return (
              <Card key={kind} style={{ gap: 8 }}>
                <Text
                  style={{ fontSize: 17, fontWeight: '700', color: colors.text }}
                  accessibilityRole="header"
                >
                  {practical ? g.docsPractical : labelled ? g.docsOfficial : t.visa.checklistTitle}
                </Text>
                {practical ? (
                  <Text style={[styles.muted, { fontSize: 14 }]}>{g.docsPracticalNote}</Text>
                ) : null}
                {docs.map((d, i) => (
                  <View
                    key={i}
                    style={{
                      borderTopWidth: 1,
                      borderTopColor: colors.border,
                      paddingTop: 6,
                      gap: 4,
                    }}
                  >
                    <Text style={{ fontWeight: '600', color: colors.text }}>
                      {d.required || practical ? d.label : `${d.label} (${t.visa.optional})`}
                    </Text>
                    {d.description ? (
                      <Text style={[styles.muted, { fontSize: 14 }]}>{d.description}</Text>
                    ) : null}
                    {d.sourceUrl ? (
                      <Button
                        kind="secondary"
                        label={g.officialSource}
                        onPress={() => void Linking.openURL(d.sourceUrl ?? '')}
                      />
                    ) : null}
                  </View>
                ))}
              </Card>
            );
          })
        : null}

      {items.length > 0 ? (
        <Card style={{ gap: 8 }}>
          <Text style={{ fontSize: 17, fontWeight: '700', color: colors.text }}>
            {t.visa.checklistTitle}
          </Text>
          <Text style={{ color: requiredLeft ? colors.muted : colors.success, fontWeight: '600' }}>
            {requiredLeft ? plural(locale, t.visa.requiredLeft, requiredLeft) : t.visa.ready}
          </Text>
          {!session.me ? <Notice text={t.visa.signInToSave} /> : null}
          {saveError ? <Notice text={t.visa.saveError} tone="error" /> : null}
          {items.map((item) => (
            <View
              key={item.id}
              style={{ borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 6 }}
            >
              <Toggle
                label={item.required ? item.label : `${item.label} (${t.visa.optional})`}
                value={checked.has(item.id)}
                onChange={(v) => void toggle(item.id, v)}
              />
              {item.description ? (
                <Text style={[styles.muted, { marginLeft: 36, fontSize: 14 }]}>
                  {item.description}
                </Text>
              ) : null}
            </View>
          ))}
        </Card>
      ) : null}

      {guide ? (
        <GuideSections
          data={guide}
          onOpenForm={() => router.push({ pathname: '/visa/[slug]/form', params: { slug } })}
        />
      ) : null}

      {data && data.visaType !== 'visa_free' ? (
        <>
          <Card style={{ gap: 10 }}>
            <Text style={{ fontSize: 17, fontWeight: '700', color: colors.text }}>
              {t.visa.appointmentTitle}
            </Text>
            <Text style={styles.muted}>{t.visa.appointmentText}</Text>
            {data.appointmentUrl ? (
              <Button
                label={
                  data.appointmentProvider
                    ? format(t.visa.appointmentButton, { provider: data.appointmentProvider })
                    : t.visa.appointmentButtonGeneric
                }
                onPress={() => void Linking.openURL(data.appointmentUrl ?? '')}
              />
            ) : (
              <Notice text={t.visa.appointmentNone} />
            )}
            {data.waitlistInfo ? (
              <View style={{ gap: 4 }}>
                <Text style={styles.label}>{t.visa.waitlistTitle}</Text>
                <Text style={styles.muted}>{data.waitlistInfo}</Text>
              </View>
            ) : null}
          </Card>

          <Card style={{ gap: 10 }}>
            <Text style={{ fontSize: 17, fontWeight: '700', color: colors.text }}>
              {t.visa.remindTitle}
            </Text>
            <Text style={styles.muted}>{t.visa.remindText}</Text>
            <Button
              label={t.visa.remindCta}
              kind="secondary"
              onPress={() =>
                session.me
                  ? router.push({
                      pathname: '/reminders/new',
                      params: { destination: data.destinationCode },
                    })
                  : router.push('/sign-in')
              }
            />
          </Card>
        </>
      ) : null}

      {[...new Set([data?.sourceUrl, ...(guide?.guide?.sources ?? [])])]
        .filter((u): u is string => !!u)
        .map((u) => (
          <Button
            key={u}
            label={t.visa.source}
            kind="secondary"
            onPress={() => void Linking.openURL(u)}
          />
        ))}
      <Text style={{ color: colors.muted, fontSize: 13 }}>{t.visa.disclaimer}</Text>
    </ScrollView>
  );
}
