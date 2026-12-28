import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Linking, ScrollView, Text, View } from 'react-native';
import { errorMessageKey, type CountryDetail } from '@/api-core';
import { BudgetCalculator } from '@/budget-calculator';
import { CountryTips } from '@/country-tips';
import { useI18n } from '@/i18n';
import { InsuranceSection, ToursSection } from '@/insurance-section';
import { countryName, format, languageName, plural } from '@/i18n-core';
import { CountryPassportBlock } from '@/passport-ui';
import { useSession } from '@/session';
import { colors } from '@/theme';
import { Button, Card, ErrorState, Loading, Notice, VisaBadge, styles } from '@/ui';

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ flexBasis: '47%', flexGrow: 1, gap: 2 }}>
      <Text style={{ color: colors.muted, fontSize: 13 }}>{label}</Text>
      <Text style={{ color: colors.text, fontSize: 16, fontWeight: '600' }}>{value}</Text>
    </View>
  );
}

export default function CountryScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const { t, locale } = useI18n();
  const session = useSession();
  const router = useRouter();
  const [data, setData] = useState<CountryDetail | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setData(await session.api.country(slug, session.passport, locale));
    } catch (e) {
      setError(t.mobile.common[errorMessageKey(e) ?? 'networkError']);
    }
  }, [
    session.api,
    session.passport,
    slug,
    locale,
    t,
    session.me?.currency,
    session.me?.passport?.expiresOn,
  ]);

  useEffect(() => {
    void load();
  }, [load]);

  if (error) return <ErrorState message={error} onRetry={() => void load()} />;
  if (!data) return <Loading />;

  const passportName = countryName(locale, data.passport);
  const rule = data.rule;
  const guide = data.guide;
  const tc = t.country;

  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 14 }}>
      <Stack.Screen options={{ title: data.name }} />
      <Text style={styles.h1} accessibilityRole="header">
        {`${data.flag} ${data.name}`}
      </Text>
      {data.airport ? (
        <Button
          label={t.calendar.cta}
          kind="secondary"
          onPress={() =>
            router.push({
              pathname: '/calendar',
              params: {
                destination: data.airport ?? '',
                ...(session.me?.homeAirport ? { origin: session.me.homeAirport } : {}),
              },
            })
          }
        />
      ) : null}
      {data.airport && session.config?.bestTimeEnabled ? (
        <Button
          label={t.bestTime.entry.country}
          kind="secondary"
          onPress={() =>
            router.push({
              pathname: '/best-time',
              params: {
                to: data.airport ?? '',
                ...(session.me?.homeAirport ? { from: session.me.homeAirport } : {}),
              },
            })
          }
        />
      ) : null}

      <Card style={{ gap: 12 }}>
        <Text style={{ fontSize: 17, fontWeight: '700', color: colors.text }}>
          {format(tc.visaTitle, { passport: passportName })}
        </Text>
        {rule ? (
          <>
            <VisaBadge type={rule.type} />
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
              <Fact
                label={tc.maxStay}
                value={
                  rule.maxStayDays
                    ? plural(locale, t.destinations.maxStay, rule.maxStayDays)
                    : tc.unknown
                }
              />
              <Fact label={tc.yourPassport} value={passportName} />
            </View>
            {rule.notes ? <Text style={styles.muted}>{rule.notes}</Text> : null}
            {rule.altEntry ? (
              <View
                style={{ gap: 6, padding: 12, borderRadius: 12, backgroundColor: colors.brandSoft }}
              >
                <Text style={{ fontWeight: '700', color: colors.text }}>{tc.altTitle}</Text>
                <Fact
                  label={tc.altVisas}
                  value={rule.altEntry.visas
                    .map((v) => t.visaList.visaNames[v as keyof typeof t.visaList.visaNames] ?? v)
                    .join(', ')}
                />
                {rule.altEntry.maxStayDays ? (
                  <Fact
                    label={tc.altStay}
                    value={plural(locale, t.destinations.maxStay, rule.altEntry.maxStayDays)}
                  />
                ) : null}
                {rule.altEntry.conditions ? (
                  <Text style={{ color: colors.text, lineHeight: 20 }}>
                    {rule.altEntry.conditions}
                  </Text>
                ) : null}
              </View>
            ) : null}
            {rule.evisaUrl ? (
              <Button
                label={tc.evisaButton}
                onPress={() => void Linking.openURL(rule.evisaUrl ?? '')}
              />
            ) : null}
            <Button
              label={tc.sourceButton}
              kind="secondary"
              onPress={() => void Linking.openURL(rule.sourceUrl)}
            />
          </>
        ) : (
          <Notice text={format(tc.noRule, { passport: passportName })} />
        )}
      </Card>

      <CountryPassportBlock country={data} signedIn={!!session.me} />

      <Card style={{ gap: 12 }}>
        <Text style={{ fontSize: 17, fontWeight: '700', color: colors.text }}>{tc.guideTitle}</Text>
        {guide ? (
          <>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
              <Fact
                label={tc.dailyBudget}
                value={format(tc.perDay, { amount: guide.dailyBudget.formatted })}
              />
              <Fact label={tc.currency} value={guide.currency} />
              <Fact label={tc.safety} value={format(tc.safetyValue, { value: guide.safety })} />
              <Fact label={tc.plug} value={guide.plugType} />
              <Fact label={tc.language} value={languageName(locale, guide.language)} />
            </View>
            {guide.tips.length ? (
              <View style={{ gap: 6 }}>
                <Text style={styles.label}>{t.tips.guideTipsLabel}</Text>
                {guide.tips.map((tip) => (
                  <Text key={tip} style={styles.muted}>{`• ${tip}`}</Text>
                ))}
              </View>
            ) : null}
          </>
        ) : (
          <Text style={styles.muted}>{tc.noGuide}</Text>
        )}
      </Card>

      <BudgetCalculator
        slug={data.slug}
        countryCode={data.code}
        visaType={rule?.type ?? null}
        hasChecklist={data.hasChecklist}
        hasGuide={guide !== null}
      />

      <CountryTips countryCode={data.code} />

      <InsuranceSection slug={data.slug} dates={{}} />
      <ToursSection slug={data.slug} />
    </ScrollView>
  );
}
