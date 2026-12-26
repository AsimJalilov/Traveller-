import { useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';
import { LedgerScreen } from '@/ledger-screen';

/** Buddy plan expense split: who owes whom (plan owner and joined members). */
export default function PlanExpensesScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const subject = useMemo(() => ({ kind: 'plan' as const, id }), [id]);
  return <LedgerScreen subject={subject} />;
}
