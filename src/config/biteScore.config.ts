/**
 * BITE SCORE CONFIGURATION
 * ------------------------
 * Every weight and threshold used by the bite score lives in this one file.
 * Weights are points out of 100; they should add up to 100 (the score is
 * normalised anyway, so other totals still give a 0–100 result).
 *
 * Each factor produces a value between 0 (bad) and 1 (ideal), which is
 * multiplied by its weight.
 */
export const BITE_CONFIG = {
  weights: {
    lowLight: 35, // dawn/dusk feeding windows
    wind: 25, // fishable, comfortable wind
    pressure: 25, // falling or stable barometer
    rain: 15, // no heavy rain
    /** Tide movement. Stays at 0 until a tide adapter (e.g. WillyWeather) is wired in. */
    tide: 0,
  },

  lowLight: {
    /** Full marks when within this many minutes of sunrise or sunset. */
    fullWithinMin: 90,
    /** Score tapers linearly to zero over this many extra minutes. */
    taperMin: 60,
  },

  wind: {
    /** Full marks below this speed (km/h). */
    idealBelowKmh: 20,
    /** Zero at or above this speed (km/h); linear between. */
    zeroAtKmh: 35,
  },

  pressure: {
    /** Look-back window for pressure trend, in hours. */
    trendHours: 3,
    /** |change| at or below this (hPa over trendHours) counts as stable. */
    stableBandHpa: 1,
    /** Score for a stable barometer (falling scores 1). */
    stableScore: 0.8,
    /** A rise of this many hPa or more over trendHours scores 0. */
    zeroAtRiseHpa: 3,
  },

  rain: {
    /** mm/h at or above which rain counts as heavy (score 0). */
    heavyMmPerHour: 4,
    /** mm/h at or above which rain counts as moderate. */
    moderateMmPerHour: 1,
    /** Score for moderate rain. */
    moderateScore: 0.5,
  },

  windows: {
    /** Number of best windows to show per day. */
    perDay: 3,
    /** Neighbouring hours within this many points of the peak join the window. */
    joinWithinPoints: 8,
    /** Maximum window length (hours). */
    maxHours: 3,
  },
} as const;

export type BiteConfig = typeof BITE_CONFIG;
