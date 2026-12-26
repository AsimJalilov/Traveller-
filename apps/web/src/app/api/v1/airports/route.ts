import { apiJson, apiLocale, apiThrottle } from '@/lib/api';
import { pickableAirports } from '@/lib/airports';

/** Published airports for the trip airport picker (public; drafts are never listed). */
export async function GET(req: Request) {
  const limited = await apiThrottle();
  if (limited) return limited;
  return apiJson({ airports: await pickableAirports(apiLocale(req)) });
}
