/**
 * Suggest a spot name and type from coordinates, using OpenStreetMap's free
 * Nominatim reverse geocoder. Usage policy: light personal use only, max 1
 * request per second — the app only calls this when you add a spot.
 * https://operations.osmfoundation.org/policies/nominatim/
 */
import type { SpotType } from '../types';

const NOMINATIM = 'https://nominatim.openstreetmap.org/reverse';

export interface PlaceSuggestion {
  name: string;
  type: SpotType | null;
}

export interface NominatimReverse {
  name?: string;
  category?: string;
  type?: string;
  address?: Record<string, string>;
}

/** Pure mapping from a Nominatim response to a suggestion (exported for tests). */
export function toSuggestion(r: NominatimReverse): PlaceSuggestion | null {
  const cat = r.category ?? '';
  const t = r.type ?? '';
  let type: SpotType | null = null;
  if (t === 'pier' || t === 'jetty' || t === 'breakwater' || t === 'groyne') type = 'pier';
  else if (t === 'beach' || t === 'coastline' || t === 'bay') type = 'beach';
  else if (cat === 'waterway' || t === 'river' || t === 'stream' || t === 'canal' || t === 'riverbank') type = 'river';

  const a = r.address ?? {};
  const area = a.suburb ?? a.town ?? a.city_district ?? a.village ?? a.city ?? a.county ?? '';
  const name = r.name?.trim();
  if (name) return { name: area && !name.includes(area) && type ? `${name} (${area})` : name, type };
  if (!area) return null;
  const noun = type === 'pier' ? 'Pier' : type === 'beach' ? 'Beach' : type === 'river' ? 'River' : 'Spot';
  return { name: `${noun} near ${area}`, type };
}

export async function suggestPlace(lat: number, lon: number): Promise<PlaceSuggestion | null> {
  const url = `${NOMINATIM}?format=jsonv2&zoom=17&addressdetails=1&accept-language=en&lat=${lat}&lon=${lon}`;
  const res = await fetch(url, { headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`Place lookup failed (${res.status})`);
  return toSuggestion((await res.json()) as NominatimReverse);
}
