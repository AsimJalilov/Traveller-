import { useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import { Text } from './themed-text';
import { ApiError, errorMessageKey } from './api-core';
import { useI18n } from './i18n';
import { format, plural } from './i18n-core';
import { colors } from './theme';
import { Button, Card, Notice, styles } from './ui';

const STARS = [1, 2, 3, 4, 5];

/** Stars (1–5) and an optional comment for a trip companion, after the trip. */
export function RatingForm({
  name,
  onSubmit,
  onDone,
}: {
  name: string;
  onSubmit: (stars: number, comment: string) => Promise<unknown>;
  onDone: () => void;
}) {
  const { t, locale } = useI18n();
  const r = t.buddy.rating;
  const errs = t.buddy.errors;
  const [stars, setStars] = useState(0);
  const [comment, setComment] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  if (done) {
    return (
      <Card>
        <Text style={{ color: colors.brand, fontWeight: '600' }}>{format(r.done, { name })}</Text>
      </Card>
    );
  }

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      await onSubmit(stars, comment.trim());
      setDone(true);
      onDone();
    } catch (e) {
      const ratingErrs = errs.rating as Record<string, string>;
      if (e instanceof ApiError && e.errors?.stars) setError(errs.stars);
      else if (e instanceof ApiError && e.errors?.comment) setError(errs.comment);
      else if (e instanceof ApiError && ratingErrs[e.code]) setError(ratingErrs[e.code] ?? null);
      else setError(t.mobile.common[errorMessageKey(e) ?? 'networkError']);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card style={{ gap: 10 }}>
      <Text style={styles.label} accessibilityRole="header">
        {r.title}
      </Text>
      <Text style={{ color: colors.text }}>{format(r.about, { name })}</Text>
      <View style={{ flexDirection: 'row', gap: 6 }} accessibilityRole="radiogroup">
        {STARS.map((n) => (
          <Pressable
            key={n}
            onPress={() => setStars(n)}
            accessibilityRole="radio"
            accessibilityState={{ checked: stars === n }}
            accessibilityLabel={plural(locale, r.star, n)}
            hitSlop={6}
            style={{ padding: 4 }}
          >
            <Text style={{ fontSize: 30, color: n <= stars ? colors.star : colors.border }}>
              {n <= stars ? '★' : '☆'}
            </Text>
          </Pressable>
        ))}
      </View>
      <TextInput
        value={comment}
        onChangeText={setComment}
        multiline
        maxLength={500}
        accessibilityLabel={r.comment}
        accessibilityHint={r.commentHint}
        placeholder={r.comment}
        style={[styles.input, { minHeight: 80, textAlignVertical: 'top' }]}
      />
      <Text style={[styles.muted, { fontSize: 13 }]}>{r.commentHint}</Text>
      {error ? <Notice text={error} tone="error" /> : null}
      <Button label={r.submit} busy={busy} onPress={() => void submit()} />
    </Card>
  );
}
