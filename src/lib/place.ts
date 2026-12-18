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
