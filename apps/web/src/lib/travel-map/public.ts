import 'server-only';
import { cache } from 'react';
import { REQUEST_LIMITS } from '@travelapp/core';
import { getPrisma, travelMapRepo, type PublicMapOwner } from '@travelapp/db';
import { clientIp, withinLimit } from '@/lib/rate-limit';
import { travelMapEnabled } from './flag';

export type PublicMapLookup =
  { kind: 'ok'; owner: PublicMapOwner } | { kind: 'not_found' } | { kind: 'rate_limited' };

/**
 * A public map by its link id. Private, unknown, replaced, deleted or switched-off maps are the
 * same `not_found` (the page then renders the localized 404, identical for all of them).
 * Cached per request, so the page and its metadata count once against the per-IP limit.
 */
export const lookupPublicMap = cache(async (publicId: string): Promise<PublicMapLookup> => {
  if (!travelMapEnabled()) return { kind: 'not_found' };
  if (!(await withinLimit(REQUEST_LIMITS.travelMapPublicIp, await clientIp())))
    return { kind: 'rate_limited' };
  const owner = await travelMapRepo.findPublicMap(getPrisma(), publicId).catch(() => null);
  return owner ? { kind: 'ok', owner } : { kind: 'not_found' };
});
