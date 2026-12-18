/**
 * BITE SCORE CONFIGURATION
 * ------------------------
 * Every weight and threshold used by the bite score lives in this one file.
 * Weights are relative points. The score is normalised over the factors that
 * could be scored for that hour, so it is always 0–100: the four weather
 * weights add to 100, and tide adds its 10 only where tide data exists.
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
    /**
     * Moving tide vs slack water. Only counts where there's tide data (coastal
     * spots); elsewhere the score is normalised over the other weights.
     * Set to 0 to leave tides out of the score entirely.
     */
    tide: 10,
  },

  tide: {
    /** Within this many minutes of a high or low counts as slack water. */
    slackWithinMin: 45,
    /** Score for slack water (a running tide scores 1). */
    slackScore: 0.4,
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
    /**
     * Wind shelter (worked out from the spot's location, see lib/exposure.ts).
     * Wind blowing off the land counts as this fraction of its speed; wind
     * across open water counts in full; in between scales linearly.
     */
    offshoreFactor: 0.5,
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
