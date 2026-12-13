import { AIRPORTS_RAW } from './airports-data';

export interface Airport {
  iata: string;
  lat: number;
  lon: number;
  /** ISO 3166-1 alpha-2 */
  country: string;
}

let index: Map<string, Airport> | null = null;

function load(): Map<string, Airport> {
  if (index) return index;
  index = new Map();
  for (const row of AIRPORTS_RAW.split(';')) {
    const iata = row.slice(0, 3);
    const [lat, lon, country] = row.slice(3).split(',');
    if (lat && lon && country)
      index.set(iata, { iata, lat: Number(lat), lon: Number(lon), country });
  }
  return index;
}

export function findAirport(iata: string): Airport | null {
  return load().get(iata.trim().toUpperCase()) ?? null;
}

/** Great-circle distance in km (the method EU261 uses). */
export function greatCircleKm(
  a: Pick<Airport, 'lat' | 'lon'>,
  b: Pick<Airport, 'lat' | 'lon'>,
): number {
  const R = 6371;
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLon = rad(b.lon - a.lon);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.sqrt(h)));
}
