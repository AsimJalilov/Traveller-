import 'server-only';
import { apiJson } from '@/lib/api';
import type { PlanWriteResult } from '@/lib/day-plan';

/** JSON response for a plan write (`/api/v1/trips/:id/plan/items…`). */
export function planResponse(r: PlanWriteResult, okStatus = 200) {
  if (r.ok) return apiJson(r.item ? { item: r.item } : { ok: true }, { status: okStatus });
  return apiJson(
    {
      error: r.error,
      ...(r.errors ? { errors: r.errors } : {}),
      ...(r.limit ? { limit: r.limit } : {}),
    },
    { status: r.status },
  );
}
