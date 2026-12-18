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
  /** Sea surface temperature (°C), from Open-Meteo's marine model. Coastal spots only. */
  seaTempC?: number | null;
  /** Rain over the 72 hours up to this hour (mm). River spots only. */
  rain72hMm?: number | null;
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
  /** Tide stage, moon and time of day when it was caught (saved from Dec 2026; older catches can be filled in from Stats). */
  context?: CatchContext | null;
}

export type TideStage = 'rising' | 'falling' | 'high' | 'low';
export type TimeOfDay = 'dawn' | 'morning' | 'afternoon' | 'dusk' | 'night';

export interface CatchContext {
  /** null when there's no tide data (rivers, or too long ago). */
  tide: TideStage | null;
  moon: string;
  /** 0..1 */
  moonIllumination: number;
  timeOfDay: TimeOfDay;
  sunrise: string | null;
  sunset: string | null;
}

export interface CatchPlace {
  name: string;
  lat: number;
  lon: number;
  type: SpotType | null;
}
