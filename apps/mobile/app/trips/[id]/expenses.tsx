import { useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';
import { LedgerScreen } from '@/ledger-screen';

/** Trip expense split: who owes whom (members only). */
export default function TripExpensesScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const subject = useMemo(() => ({ kind: 'trip' as const, id }), [id]);
  return <LedgerScreen subject={subject} />;
}
