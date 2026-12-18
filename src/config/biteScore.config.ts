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
    tide: 15,
    /**
     * Waves, judged by spot type (beaches like some, piers don't). Only
     * counts where there's wave data and the spot is a pier or beach.
     */
    swell: 10,
    /** Rain over the last 3 days, for river spots only (fresh run-off). */
    runoff: 10,
  },

  tide: {
    /** Within this many minutes of a high or low counts as slack water. */
    slackWithinMin: 45,
    /** Score for slack water (a running tide scores 1). */
    slackScore: 0.4,
    /**
     * Tide strength. Big "spring" tides around new and full moon move much
     * more water than small "neap" tides at the quarter moons. A running tide
     * scores this at the smallest neap, rising to 1 at the biggest spring.
     */
    neapScore: 0.65,
    /** Spring tides peak about this many days after new or full moon. */
    springLagDays: 1.5,
  },

  swell: {
    /** Beaches: waves in this range (m) are ideal, stirring up the gutters. */
    beachIdealMinM: 0.4,
    beachIdealMaxM: 1.5,
    /** Beaches: score when it's flatter than the ideal range. */
    beachFlatScore: 0.75,
    /** Beaches: score reaches 0 at this wave height (m). */
    beachZeroAtM: 2.5,
    /** Piers and jetties: full marks below this (m)... */
    pierIdealBelowM: 0.6,
    /** ...and 0 at this height (m); linear between. */
    pierZeroAtM: 2,
  },

  runoff: {
    /** River spots: rain over the last 72 h (mm). Below `freshFromMm` = settled water. */
    freshFromMm: 5,
    /** Up to here: fresh run-off, often brings bream and perch on the bite. */
    freshToMm: 25,
    /** Above `freshToMm` the water gets murky; at `floodMm` it's flooding and dirty. */
    floodMm: 60,
    /** Scores for settled, murky and flood water (fresh run-off scores 1). */
    settledScore: 0.75,
    murkyScore: 0.55,
    floodScore: 0.15,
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
