import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Linking, ScrollView, View } from 'react-native';
import { Text } from '@/themed-text';
import { errorMessageKey, type CountryDetail } from '@/api-core';
import { BudgetCalculator } from '@/budget-calculator';
import { CountryTips } from '@/country-tips';
import { useI18n } from '@/i18n';
import { InsuranceSection, ToursSection } from '@/insurance-section';
import { countryName, format, languageName, plural } from '@/i18n-core';
import { CountryPassportBlock } from '@/passport-ui';
import { TravelMapToggle } from '@/travel-map-toggle';
import { useSession } from '@/session';
import { colors, semantic, textStyle } from '@/theme';
import { AppIcon, type IonName, type SfName } from '@/app-icon';
import {
  Button,
  Disclosure,
  ErrorState,
  ListRow,
  ListSection,
  Loading,
  Notice,
  VisaBadge,
  styles,
} from '@/ui';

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

  const icon = (sf: SfName, ion: IonName) => (
    <AppIcon sf={sf} ion={ion} size={17} color={semantic.tint} />
  );

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={{ padding: 16, gap: 24 }}
    >
      <Stack.Screen options={{ title: data.name, headerLargeTitle: true }} />
      {/* Header: flag, visa badge + stay in one line, one filled action. */}
      <View style={{ gap: 12 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Text style={{ fontSize: 44 }} accessibilityElementsHidden importantForAccessibility="no">
            {data.flag}
          </Text>
          <View style={{ flex: 1, gap: 6 }}>
            {rule ? <VisaBadge type={rule.type} /> : null}
            {rule?.maxStayDays ? (
              <Text style={[textStyle.subhead, { color: semantic.secondaryLabel }]}>
                {plural(locale, t.destinations.maxStay, rule.maxStayDays)}
              </Text>
            ) : null}
          </View>
        </View>
        {data.airport ? (
          <Button
            label={tc.cheapDates}
            kind="filled"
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
            kind="plain"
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
      </View>

      {rule ? (
        <ListSection title={format(tc.visaTitle, { passport: passportName })}>
          <ListRow title={tc.visaType} value={t.visaType[rule.type]} />
          <ListRow
            title={tc.maxStay}
            value={
              rule.maxStayDays
                ? plural(locale, t.destinations.maxStay, rule.maxStayDays)
                : tc.unknown
            }
          />
          <ListRow title={tc.yourPassport} value={passportName} />
          {data.hasChecklist ? (
            <ListRow
              title={t.visa.countryCta}
              icon={icon('doc.text', 'document-text-outline')}
              onPress={() => router.push({ pathname: '/visa/[slug]', params: { slug: data.slug } })}
            />
          ) : null}
          {rule.evisaUrl ? (
            <ListRow
              title={tc.evisaButton}
              icon={icon('globe', 'globe-outline')}
              onPress={() => void Linking.openURL(rule.evisaUrl ?? '')}
            />
          ) : null}
          <ListRow
            title={tc.sourceButton}
            icon={icon('checkmark.shield', 'shield-checkmark-outline')}
            onPress={() => void Linking.openURL(rule.sourceUrl)}
          />
        </ListSection>
      ) : (
        <Notice text={format(tc.noRule, { passport: passportName })} />
      )}
      {rule?.altEntry ? (
        <View style={{ gap: 6, padding: 12, borderRadius: 12, backgroundColor: colors.brandSoft }}>
          <Text style={[textStyle.headline, { color: semantic.label }]}>{tc.altTitle}</Text>
          <Text style={{ color: semantic.label, lineHeight: 20 }}>
            {`${tc.altVisas}: ${rule.altEntry.visas
              .map((v) => t.visaList.visaNames[v as keyof typeof t.visaList.visaNames] ?? v)
              .join(', ')}`}
          </Text>
          {rule.altEntry.maxStayDays ? (
            <Text style={{ color: semantic.label, lineHeight: 20 }}>
              {`${tc.altStay}: ${plural(locale, t.destinations.maxStay, rule.altEntry.maxStayDays)}`}
            </Text>
          ) : null}
          {rule.altEntry.conditions ? (
            <Text style={{ color: semantic.label, lineHeight: 20 }}>
              {rule.altEntry.conditions}
            </Text>
          ) : null}
        </View>
      ) : null}
      {rule?.notes ? <Text style={styles.muted}>{rule.notes}</Text> : null}

      <CountryPassportBlock country={data} signedIn={!!session.me} />

      {session.me && data.travelMap ? (
        <TravelMapToggle key={data.code} code={data.code} initial={data.travelMap} />
      ) : null}

      <Disclosure
        standalone
        title={t.calculator.title}
        icon={icon('wallet.pass', 'wallet-outline')}
      >
        <BudgetCalculator
          bare
          slug={data.slug}
          countryCode={data.code}
          visaType={rule?.type ?? null}
          hasChecklist={data.hasChecklist}
          hasGuide={guide !== null}
        />
      </Disclosure>

      {guide ? (
        <ListSection title={tc.guideTitle}>
          <ListRow
            title={tc.dailyBudget}
            value={format(tc.perDay, { amount: guide.dailyBudget.formatted })}
          />
          <ListRow title={tc.currency} value={guide.currency} />
          <ListRow title={tc.language} value={languageName(locale, guide.language)} />
          <ListRow title={tc.plug} value={guide.plugType} />
          <ListRow title={tc.safety} value={format(tc.safetyValue, { value: guide.safety })} />
        </ListSection>
      ) : (
        <ListSection title={tc.guideTitle}>
          <ListRow title={tc.noGuide} />
        </ListSection>
      )}
      {guide?.tips.length ? (
        <ListSection title={t.tips.guideTipsLabel}>
          {guide.tips.map((tip) => (
            <ListRow key={tip} title={tip} />
          ))}
        </ListSection>
      ) : null}

      <CountryTips countryCode={data.code} />

      {/* Səfər üçün: partner offers behind closed rows; they load when opened. */}
      <ListSection title={tc.forTrip}>
        <Disclosure title={t.insurance.title} icon={icon('cross.case', 'medkit-outline')}>
          <InsuranceSection bare slug={data.slug} dates={{}} />
        </Disclosure>
        <Disclosure title={t.tours.title} icon={icon('map', 'map-outline')}>
          <ToursSection bare slug={data.slug} />
        </Disclosure>
      </ListSection>
    </ScrollView>
  );
}
