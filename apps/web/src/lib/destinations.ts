import 'server-only';
import { compareByEase, getFreshness, type Freshness, type VisaType } from '@travelapp/core';
import { getPrisma } from '@travelapp/db';
import type { Locale } from '@travelapp/i18n';

export interface DestinationCard {
  code: string;
  slug: string;
  name: string;
  flag: string;
  type: VisaType;
  maxStayDays: number | null;
  freshness: Freshness;
  sourceUrl: string;
}

const NAME_FIELD = { az: 'nameAz', en: 'nameEn', ru: 'nameRu', tr: 'nameTr' } as const;

/** Returns null when the database is unreachable so the UI can show a friendly error. */
export async function getEasyDestinations(
  passportCountryCode: string,
  locale: Locale,
): Promise<DestinationCard[] | null> {
  try {
    const rules = await getPrisma().visaRule.findMany({
      where: { passportCountryCode, type: { not: 'visa_required' } },
      include: { destination: true },
    });
    const now = new Date();
    return rules
      .map((r) => ({
        code: r.destinationCode,
        slug: r.destination.slug,
        name: r.destination[NAME_FIELD[locale]],
        flag: r.destination.flagEmoji ?? '',
        type: r.type,
        maxStayDays: r.maxStayDays,
        freshness: getFreshness(r.lastVerifiedAt, now),
        sourceUrl: r.sourceUrl,
      }))
      .sort((a, b) => compareByEase(a.type, b.type) || a.name.localeCompare(b.name, locale));
  } catch (error) {
    console.error('[destinations] failed to load visa rules', error);
    return null;
  }
}
