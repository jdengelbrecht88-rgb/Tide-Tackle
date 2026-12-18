/**
 * Rough fishing areas, used to describe where a shared catch came from without
 * giving away the exact spot. The nearest area centre within its radius wins.
 * Edit freely: the poster can also change the area before sharing.
 */
export interface Region {
  name: string;
  lat: number;
  lon: number;
  radiusKm: number;
}

export const REGIONS: Region[] = [
  { name: 'Port Phillip Bay & Melbourne', lat: -38.05, lon: 144.88, radiusKm: 38 },
  { name: 'Geelong & Bellarine', lat: -38.17, lon: 144.45, radiusKm: 20 },
  { name: 'Mornington Peninsula', lat: -38.42, lon: 144.88, radiusKm: 14 },
  { name: 'Western Port', lat: -38.33, lon: 145.27, radiusKm: 20 },
  { name: 'Phillip Island & Bass Coast', lat: -38.52, lon: 145.45, radiusKm: 30 },
  { name: 'Yarra Valley', lat: -37.7, lon: 145.5, radiusKm: 25 },
  { name: 'Surf Coast', lat: -38.4, lon: 144.2, radiusKm: 30 },
  { name: 'Great Ocean Road & Otways', lat: -38.75, lon: 143.6, radiusKm: 45 },
  { name: 'Warrnambool & Port Fairy', lat: -38.35, lon: 142.4, radiusKm: 45 },
  { name: 'Portland & Glenelg', lat: -38.3, lon: 141.6, radiusKm: 55 },
  { name: 'Wilsons Prom & Corner Inlet', lat: -38.8, lon: 146.3, radiusKm: 45 },
  { name: 'Gippsland Lakes', lat: -37.92, lon: 147.75, radiusKm: 45 },
  { name: 'East Gippsland', lat: -37.7, lon: 148.6, radiusKm: 70 },
  { name: 'Mallacoota', lat: -37.55, lon: 149.75, radiusKm: 40 },
  { name: 'Eildon & Goulburn', lat: -37.2, lon: 145.9, radiusKm: 50 },
  { name: 'Ballarat & Central Highlands', lat: -37.55, lon: 143.85, radiusKm: 50 },
  { name: 'Bendigo & Loddon', lat: -36.75, lon: 144.3, radiusKm: 50 },
  { name: 'Murray River (Echuca)', lat: -36.15, lon: 144.75, radiusKm: 70 },
  { name: 'Murray River (Mildura)', lat: -34.2, lon: 142.15, radiusKm: 90 },
  { name: 'North East & Alpine', lat: -36.6, lon: 147.1, radiusKm: 80 },
  { name: 'Grampians & Wimmera', lat: -37.1, lon: 142.4, radiusKm: 75 },
];

function km(aLat: number, aLon: number, bLat: number, bLon: number): number {
  const r = (d: number) => (d * Math.PI) / 180;
  const h = Math.sin(r(bLat - aLat) / 2) ** 2 + Math.cos(r(aLat)) * Math.cos(r(bLat)) * Math.sin(r(bLon - aLon) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

/** A rough area name for a position: an area from the list, else "Victoria", else "". */
export function roughArea(lat: number, lon: number): string {
  let best: { name: string; d: number } | null = null;
  for (const g of REGIONS) {
    const d = km(lat, lon, g.lat, g.lon);
    if (d <= g.radiusKm && (!best || d < best.d)) best = { name: g.name, d };
  }
  if (best) return best.name;
  return lat < -33.9 && lat > -39.3 && lon > 140.9 && lon < 150.1 ? 'Victoria' : '';
}
