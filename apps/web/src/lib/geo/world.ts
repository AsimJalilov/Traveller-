import { feature } from 'topojson-client';
import type { FeatureCollection, Geometry } from 'geojson';
import type { GeometryCollection, Topology } from 'topojson-specification';
import atlas from 'world-atlas/countries-110m.json';

type Atlas = Topology<{ countries: GeometryCollection<{ name: string }> }>;

/** Natural Earth 1:110m countries; feature ids are ISO 3166-1 numeric codes ("031" = Azerbaijan). */
export const worldCountries = feature(
  atlas as unknown as Atlas,
  (atlas as unknown as Atlas).objects.countries,
) as FeatureCollection<Geometry, { name: string }>;

/** Countries drawable on the map (tiny island states like the Maldives are missing at this scale). */
export const MAP_COUNTRY_IDS = new Set(worldCountries.features.map((f) => String(f.id)));
