export type SpotType = 'pier' | 'beach' | 'river';

export interface Spot {
  id: string;
  name: string;
  lat: number;
  lon: number;
  type: SpotType;
  targetSpecies: string[];
  notes: string;
}

/** One hour of combined weather + marine forecast. `time` is local Melbourne time, "YYYY-MM-DDTHH:MM". */
export interface HourConditions {
  time: string;
  temperatureC: number | null;
  windKmh: number | null;
  windGustKmh: number | null;
  windDirDeg: number | null;
  precipMm: number | null;
  pressureHpa: number | null;
  waveHeightM: number | null;
  wavePeriodS: number | null;
  /** Sea level vs mean sea level (m), from Open-Meteo's model. Coastal spots only. */
  tideHeightM?: number | null;
}

export interface DayAstro {
  date: string; // YYYY-MM-DD
  sunrise: string; // local "YYYY-MM-DDTHH:MM"
  sunset: string;
}

export interface TideEvent {
  time: string; // local "YYYY-MM-DDTHH:MM"
  type: 'high' | 'low';
  heightM: number;
}

export interface Forecast {
  spotId: string;
  fetchedAt: number;
  hours: HourConditions[];
  days: DayAstro[];
  tides: TideEvent[];
  marineAvailable: boolean;
  tideSource: string | null;
}

export interface CatchEntry {
  id: string;
  dateTime: string; // local "YYYY-MM-DDTHH:MM"
  spotId: string;
  species: string;
  lengthCm: number | null;
  weightKg: number | null;
  baitRig: string;
  notes: string;
  /** Key into the photo store (IndexedDB), if a photo was attached. */
  photoId: string | null;
  conditions: HourConditions | null;
  conditionsNote?: string;
  /** Where it was caught, when that isn't one of your spots ("Use my location"). Takes priority over spotId. */
  place?: CatchPlace | null;
}

export interface CatchPlace {
  name: string;
  lat: number;
  lon: number;
  type: SpotType | null;
}
