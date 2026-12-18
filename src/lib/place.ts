import type { CatchEntry, CatchPlace, Spot } from '../types';

/** Where a catch was made: its own place if it has one, else its spot. */
export function placeOf(c: Pick<CatchEntry, 'place' | 'spotId'>, spots: Spot[]): CatchPlace | null {
  if (c.place) return c.place;
  const s = spots.find((x) => x.id === c.spotId);
  return s ? { name: s.name, lat: s.lat, lon: s.lon, type: s.type } : null;
}

export const placeName = (c: Pick<CatchEntry, 'place' | 'spotId'>, spots: Spot[]) => placeOf(c, spots)?.name ?? 'Deleted spot';

/** A stand-in spot so the weather lookup works for a place that isn't saved as a spot. */
export const placeAsSpot = (p: CatchPlace, key: string): Spot => ({
  id: `place-${key}`,
  name: p.name,
  lat: p.lat,
  lon: p.lon,
  type: p.type ?? 'beach', // unknown: try marine data too
  targetSpecies: [],
  notes: '',
});

/** Ask the phone for its position. */
export function currentPosition(): Promise<{ lat: number; lon: number }> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error('Location is not available on this device.'));
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: Number(p.coords.latitude.toFixed(5)), lon: Number(p.coords.longitude.toFixed(5)) }),
      (e) =>
        reject(
          new Error(
            e.code === e.PERMISSION_DENIED
              ? 'Location is turned off for this app. Allow it in your phone’s settings, or pick a spot instead.'
              : `Couldn’t get your location (${e.message}).`,
          ),
        ),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 30000 },
    );
  });
}

/** Opens the phone's maps app at a place: Apple Maps on iPhone, Google Maps elsewhere. */
export function mapsUrl(p: { name: string; lat: number; lon: number }): string {
  const ua = typeof navigator === 'undefined' ? '' : navigator.userAgent;
  const ios = /iPhone|iPad|iPod/.test(ua) || (ua.includes('Macintosh') && navigator.maxTouchPoints > 1);
  return ios
    ? `https://maps.apple.com/?ll=${p.lat},${p.lon}&q=${encodeURIComponent(p.name)}`
    : `https://www.google.com/maps/search/?api=1&query=${p.lat},${p.lon}`;
}
