import { parseMapOptions, validateDays, type TravelMapOptions } from '@travelapp/core';

/** Input parsing for the travel map API and server actions (pure; unit-tested). */

export const parseCode = (v: unknown): string | null => {
  const s = typeof v === 'string' ? v.trim().toUpperCase() : '';
  return /^[A-Z]{2}$/.test(s) ? s : null;
};

/** `days` from a body: number 1–3 650, null (clear), or 'invalid'. */
export function parseDaysField(body: Record<string, unknown> | null): number | null | 'invalid' {
  if (!body || !('days' in body)) return 'invalid';
  const d = body.days;
  if (d === null) return null;
  return validateDays(d) ? d : 'invalid';
}

/** Text field from a form: empty → null, else a whole number 1–3 650 or 'invalid'. */
export function parseDaysText(v: unknown): number | null | 'invalid' {
  const s = typeof v === 'string' ? v.trim().replace(/[\s\u00a0.,]/g, '') : '';
  if (s === '') return null;
  if (!/^\d+$/.test(s)) return 'invalid';
  const n = Number(s);
  return validateDays(n) ? n : 'invalid';
}

export interface BatchBody {
  add: { code: string; days?: number | null }[];
  remove: string[];
}

/** `{ add: [{ code, days? }], remove: [code] }`; returns an error code string when malformed. */
export function parseBatch(
  body: Record<string, unknown> | null,
  max: number,
): BatchBody | 'invalid' | 'country_unknown' | 'days_invalid' | 'too_many' {
  if (!body) return 'invalid';
  const add = body.add ?? [];
  const remove = body.remove ?? [];
  if (!Array.isArray(add) || !Array.isArray(remove)) return 'invalid';
  if (add.length + remove.length > max) return 'too_many';
  const out: BatchBody = { add: [], remove: [] };
  const seen = new Set<string>();
  for (const a of add) {
    const item = a && typeof a === 'object' ? (a as Record<string, unknown>) : null;
    const code = parseCode(item?.code);
    if (!item || !code) return 'country_unknown';
    if (seen.has(code)) continue;
    seen.add(code);
    if (item.days === undefined) out.add.push({ code });
    else if (item.days === null || validateDays(item.days))
      out.add.push({ code, days: item.days as number | null });
    else return 'days_invalid';
  }
  for (const r of remove) {
    const code = parseCode(r);
    if (!code) return 'country_unknown';
    if (!seen.has(code)) out.remove.push(code);
  }
  return out;
}

/** `{ visibility?, options? }` for PATCH settings; 'options_invalid' when malformed. */
export function parseSettings(
  body: Record<string, unknown> | null,
  current: TravelMapOptions,
): { visibility?: 'private' | 'public'; options?: TravelMapOptions } | 'options_invalid' {
  if (!body) return 'options_invalid';
  const out: { visibility?: 'private' | 'public'; options?: TravelMapOptions } = {};
  if (body.visibility !== undefined) {
    if (body.visibility !== 'private' && body.visibility !== 'public') return 'options_invalid';
    out.visibility = body.visibility;
  }
  if (body.options !== undefined) {
    const o = parseMapOptions(body.options, current);
    if (!o) return 'options_invalid';
    out.options = o;
  }
  return out;
}

/** Card query `?format=story|square&days=1&visaFree=1&names=0&name=0` over the saved options. */
export function parseCardQuery(
  params: URLSearchParams,
  saved: TravelMapOptions,
): { format: 'story' | 'square'; options: TravelMapOptions } {
  const flag = (key: keyof TravelMapOptions) => {
    const v = params.get(key);
    return v === '1' || v === 'true' ? true : v === '0' || v === 'false' ? false : saved[key];
  };
  return {
    format: params.get('format') === 'story' ? 'story' : 'square',
    options: {
      days: flag('days'),
      visaFree: flag('visaFree'),
      names: flag('names'),
      name: flag('name'),
    },
  };
}
