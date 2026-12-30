import { useState, type ReactNode } from 'react';
import { Alert, Linking, Platform, Pressable, View } from 'react-native';
import { Text } from './themed-text';
import {
  ApiError,
  type VisaApplicationItem,
  type VisaApplicationPatch,
  type VisaGuideResult,
} from './api-core';
import { DateField } from './date-field';
import { useI18n } from './i18n';
import { format, formatMoney } from './i18n-core';
import { colors } from './theme';
import { Button, Card, Chip, Notice, Toggle, styles } from './ui';

/** Collapsible guide section (accordion): 44 px header, state announced. */
export function Accordion({
  title,
  defaultOpen = false,
  children,
}: {
  title: string;
  defaultOpen?: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <Card style={{ gap: 10 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen(!open)}
        style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 8 }}
      >
        <Text
          accessibilityRole="header"
          style={{ flex: 1, fontSize: 17, fontWeight: '700', color: colors.text }}
        >
          {title}
        </Text>
        <Text importantForAccessibility="no" style={{ color: colors.muted, fontSize: 18 }}>
          {open ? '▴' : '▾'}
        </Text>
      </Pressable>
      {open ? children : null}
    </Card>
  );
}

/** Fictional sample value: dashed box, never copyable. */
export function SampleBlock({ label, value }: { label: string; value: string }) {
  return (
    <View
      style={{
        borderWidth: 2,
        borderStyle: 'dashed',
        borderColor: colors.borderStrong,
        backgroundColor: colors.subtle,
        borderRadius: 10,
        padding: 10,
        gap: 4,
      }}
    >
      <Text style={{ fontSize: 12, fontWeight: '700', color: colors.muted }}>{label}</Text>
      <Text
        selectable={false}
        style={{ fontFamily: 'monospace', color: colors.text, fontSize: 15 }}
      >
        {value}
      </Text>
    </View>
  );
}

export function GuideSections({
  data,
  onOpenForm,
}: {
  data: VisaGuideResult;
  onOpenForm: () => void;
}) {
  const { t, locale } = useI18n();
  const g = t.visaGuide;
  const guide = data.guide;
  if (!guide) return null;
  return (
    <>
      {guide.steps.length > 0 ? (
        <Accordion title={g.sections.steps} defaultOpen>
          {guide.intro ? <Text style={styles.muted}>{guide.intro}</Text> : null}
          {guide.steps.map((s, i) => (
            <View key={i} style={{ flexDirection: 'row', gap: 10 }}>
              <Text style={{ fontWeight: '700', color: colors.brand, width: 22 }}>{i + 1}</Text>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={{ fontWeight: '600', color: colors.text }}>{s.title}</Text>
                <Text style={styles.muted}>{s.text}</Text>
                {s.officialUrl ? (
                  <Button
                    kind="secondary"
                    label={g.officialLink}
                    onPress={() => void Linking.openURL(s.officialUrl ?? '')}
                  />
                ) : null}
              </View>
            </View>
          ))}
          {guide.officialApplyUrl ? (
            <Button
              kind="secondary"
              label={g.officialApply}
              onPress={() => void Linking.openURL(guide.officialApplyUrl ?? '')}
            />
          ) : null}
        </Accordion>
      ) : null}
      {data.form ? (
        <Accordion title={g.sections.form}>
          <Text style={{ fontWeight: '600', color: colors.text }}>{data.form.name}</Text>
          <Button label={g.formOpen} onPress={onOpenForm} />
        </Accordion>
      ) : null}
      {guide.mistakes.length > 0 ? (
        <Accordion title={g.sections.mistakes}>
          {guide.mistakes.map((m, i) => (
            <View
              key={i}
              style={{
                gap: 4,
                borderTopWidth: i ? 1 : 0,
                borderTopColor: colors.border,
                paddingTop: i ? 8 : 0,
              }}
            >
              <Text style={{ color: colors.text }}>
                <Text style={{ fontWeight: '700' }}>{`⚠ ${g.mistakeWrong}: `}</Text>
                {m.wrong}
              </Text>
              <Text style={{ color: colors.text }}>
                <Text style={{ fontWeight: '700' }}>{`✓ ${g.mistakeRight}: `}</Text>
                {m.right}
              </Text>
            </View>
          ))}
        </Accordion>
      ) : null}
      {guide.fees.length > 0 ? (
        <Accordion title={g.sections.fees}>
          {guide.fees.map((f, i) => (
            <View key={i} style={{ gap: 2 }}>
              <Text style={{ fontWeight: '600', color: colors.text }}>{f.category}</Text>
              <Text style={styles.muted}>
                {`${g.feeAmount}: ${
                  f.amountCents !== null && f.currency
                    ? formatMoney(locale, f.amountCents, f.currency)
                    : g.feeNotStated
                }`}
              </Text>
              <Text style={styles.muted}>{`${g.feeProcessing}: ${f.processing}`}</Text>
            </View>
          ))}
          {guide.feesSourceUrl ? (
            <Button
              kind="secondary"
              label={g.feeSource}
              onPress={() => void Linking.openURL(guide.feesSourceUrl ?? '')}
            />
          ) : null}
        </Accordion>
      ) : null}
    </>
  );
}

const todayIso = () => new Date().toISOString().slice(0, 10);

/** Application tracker: 4 steps, appointment date only, reminder switch. */
export function TrackerCard({
  app,
  active,
  maxActive,
  signedIn,
  appointmentUrl,
  onStart,
  onUpdate,
  onDelete,
  onSignIn,
  onWeekly,
  onOpenList,
}: {
  app: VisaApplicationItem | null;
  active: number;
  maxActive: number;
  signedIn: boolean;
  appointmentUrl: string | null;
  onStart: () => Promise<void>;
  onUpdate: (patch: VisaApplicationPatch) => Promise<void>;
  onDelete: () => Promise<void>;
  onSignIn: () => void;
  onWeekly: () => void;
  /** "Müraciətlərim" list (from the limit notice). */
  onOpenList: () => void;
}) {
  const { t } = useI18n();
  const tt = t.visaGuide.tracker;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(
        e instanceof ApiError && e.code === 'application_limit' ? tt.limitReached : tt.saveError,
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card style={{ gap: 10 }}>
      <Text
        accessibilityRole="header"
        style={{ fontSize: 17, fontWeight: '700', color: colors.text }}
      >
        {t.visaGuide.sections.tracker}
      </Text>
      {!signedIn ? (
        <>
          <Text style={styles.muted}>{tt.signIn}</Text>
          <Button label={tt.signInCta} onPress={onSignIn} />
        </>
      ) : !app ? (
        <>
          <Text style={styles.muted}>{tt.empty}</Text>
          {active >= maxActive ? (
            <>
              <Notice text={tt.limitReached} />
              <Button kind="secondary" label={tt.limitLink} onPress={onOpenList} />
            </>
          ) : (
            <Button label={tt.start} disabled={busy} onPress={() => void run(onStart)} />
          )}
        </>
      ) : (
        <>
          <Text style={{ fontWeight: '600', color: colors.text }}>
            {format(tt.stepOf, { n: app.position.number, total: app.position.total })}
            {app.position.next
              ? ` · ${format(tt.next, { step: tt.steps[app.position.next] })}`
              : ''}
          </Text>
          <Toggle
            label={tt.steps.documents}
            value={app.documentsReady}
            disabled={busy}
            onChange={(v) => void run(() => onUpdate({ documentsReady: v }))}
          />
          <Toggle
            label={tt.steps.appointment}
            value={app.appointmentBooked}
            disabled={busy}
            onChange={(v) => void run(() => onUpdate({ appointmentBooked: v }))}
          />
          {appointmentUrl ? (
            <Button
              kind="secondary"
              label={tt.bookOfficial}
              onPress={() => void Linking.openURL(appointmentUrl)}
            />
          ) : null}
          {app.appointmentBooked ? (
            <View style={{ gap: 4 }}>
              <DateField
                label={tt.appointmentDate}
                value={app.appointmentDate ?? todayIso()}
                onChange={(d) => void run(() => onUpdate({ appointmentDate: d }))}
              />
              <Text style={[styles.muted, { fontSize: 13 }]}>{tt.appointmentHint}</Text>
              <Toggle
                variant="switch"
                label={tt.remindAppointment}
                value={app.remindAppointment}
                disabled={busy}
                onChange={(v) => void run(() => onUpdate({ remindAppointment: v }))}
              />
            </View>
          ) : (
            <Button kind="secondary" label={tt.weekly} onPress={onWeekly} />
          )}
          <Toggle
            label={tt.steps.applied}
            value={app.applied}
            disabled={busy}
            onChange={(v) => void run(() => onUpdate({ applied: v }))}
          />
          <Text style={styles.label}>{tt.decisionLabel}</Text>
          {app.applied || app.decision !== 'pending' ? (
            <View
              accessibilityRole="radiogroup"
              style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}
            >
              {(['pending', 'approved', 'refused', 'withdrawn'] as const).map((d) => (
                <Chip
                  key={d}
                  radio
                  label={tt.decisions[d]}
                  selected={app.decision === d}
                  onPress={() => void run(() => onUpdate({ decision: d }))}
                />
              ))}
            </View>
          ) : (
            <Text style={[styles.muted, { fontSize: 13 }]}>{tt.decisionAfterApplied}</Text>
          )}
          <Text style={[styles.muted, { fontSize: 13 }]}>{tt.privacy}</Text>
          <Button
            kind="secondary"
            label={tt.remove}
            disabled={busy}
            onPress={() => {
              if (Platform.OS === 'web') {
                if (globalThis.confirm?.(tt.confirmRemove)) void run(onDelete);
                return;
              }
              Alert.alert(tt.confirmRemove, undefined, [
                { text: t.mobile.common.cancel, style: 'cancel' },
                { text: tt.remove, style: 'destructive', onPress: () => void run(onDelete) },
              ]);
            }}
          />
        </>
      )}
      {error ? <Notice text={error} tone="error" /> : null}
    </Card>
  );
}
