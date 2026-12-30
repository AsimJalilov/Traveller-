import 'server-only';
import { getPrisma, travelMapRepo } from '@travelapp/db';
import { plural, type Locale, type Messages } from '@travelapp/i18n';
import { travelMapEnabled } from './flag';

/** Value of the "Səyahət xəritəm" row (Kəşf et Hesabım, Profil): "{n} ölkə"; null when off. */
export async function travelMapRowValue(
  user: { id: string; passports: { countryCode: string }[] } | null,
  t: Messages,
  locale: Locale,
): Promise<{ value: string } | null> {
  if (!user || !travelMapEnabled()) return null;
  const n = await travelMapRepo
    .countVisited(getPrisma(), user.id, user.passports[0]?.countryCode ?? null)
    .catch(() => 0);
  return { value: plural(locale, t.travelMap.stats.countriesCount, n) };
}
