import { useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ScrollView } from 'react-native';
import { DiscountCodeCard } from '@/discount-code-card';
import type { DiscountCode } from '@/discount-codes-api';
import { ApiError } from '@/api-core';
import { useI18n } from '@/i18n';
import { useSession } from '@/session';
import { ErrorState, Loading, Notice } from '@/ui';

export default function DiscountCodeScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useI18n();
  const tc = t.discountCodes;
  const session = useSession();
  const [code, setCode] = useState<DiscountCode | null>(null);
  const [error, setError] = useState<'gone' | 'load' | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setCode((await session.discountCodes.get(id ?? '')).code);
    } catch (e) {
      setError(e instanceof ApiError && e.status === 404 ? 'gone' : 'load');
    }
  }, [id, session.discountCodes]);

  useEffect(() => {
    void load();
  }, [load]);

  if (error === 'gone')
    return (
      <ScrollView contentContainerStyle={{ padding: 16 }}>
        <Notice text={tc.errors.gone} />
      </ScrollView>
    );
  if (error) return <ErrorState message={tc.errors.loadError} onRetry={() => void load()} />;
  if (!code) return <Loading />;
  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }}>
      <DiscountCodeCard code={code} detail />
      <Notice text={tc.disclaimer} />
    </ScrollView>
  );
}
