import { describe, expect, it } from 'vitest';
import { lowLightFactor, pressureFactor, rainFactor, scoreAll, topWindows, windFactor } from './biteScore';
import { moonPhase } from './moon';
import type { DayAstro, HourConditions } from '../types';

const day: DayAstro = { date: '2026-12-18', sunrise: '2026-12-18T05:54', sunset: '2026-12-18T20:38' };

function hour(h: number, over: Partial<HourConditions> = {}): HourConditions {
  return {
    time: `2026-12-18T${String(h).padStart(2, '0')}:00`,
    temperatureC: 20,
    windKmh: 10,
    windGustKmh: 15,
    windDirDeg: 180,
    precipMm: 0,
    pressureHpa: 1015,
    waveHeightM: 0.5,
    wavePeriodS: 6,
    ...over,
  };
}

describe('factors', () => {
  it('gives full low-light marks near sunrise and none at midday', () => {
    expect(lowLightFactor('2026-12-18T06:00', day).value).toBe(1);
    expect(lowLightFactor('2026-12-18T13:00', day).value).toBe(0);
    const taper = lowLightFactor('2026-12-18T08:00', day).value; // ~126 min after sunrise
    expect(taper).toBeGreaterThan(0);
    expect(taper).toBeLessThan(1);
  });

  it('penalises wind of 20 km/h and over', () => {
    expect(windFactor(15).value).toBe(1);
    expect(windFactor(25).value).toBeLessThan(1);
    expect(windFactor(40).value).toBe(0);
  });

  it('prefers falling over stable over rising pressure', () => {
    const mk = (ps: number[]) => ps.map((p, i) => hour(i, { pressureHpa: p }));
    const falling = pressureFactor(mk([1020, 1019, 1018, 1017]), 3).value;
    const stable = pressureFactor(mk([1015, 1015, 1015, 1015]), 3).value;
    const rising = pressureFactor(mk([1010, 1011, 1012, 1013]), 3).value;
    expect(falling).toBe(1);
    expect(stable).toBeLessThan(falling);
    expect(rising).toBeLessThan(stable);
  });

  it('zeroes heavy rain', () => {
    expect(rainFactor(0).value).toBe(1);
    expect(rainFactor(2).value).toBe(0.5);
    expect(rainFactor(6).value).toBe(0);
  });
});

describe('scoring & windows', () => {
  const hours = Array.from({ length: 24 }, (_, h) => hour(h, h >= 11 && h <= 15 ? { windKmh: 32 } : {}));
  const scores = scoreAll(hours, [day]);

  it('scores 0–100 with explanations', () => {
    for (const s of scores) {
      expect(s.score).toBeGreaterThanOrEqual(0);
      expect(s.score).toBeLessThanOrEqual(100);
      expect(s.factors).toHaveLength(4);
      s.factors.forEach((f) => expect(f.text.length).toBeGreaterThan(5));
    }
    expect(scores[6].score).toBeGreaterThan(scores[13].score);
  });

  it('returns 3 non-overlapping windows around dawn and dusk', () => {
    const w = topWindows(scores);
    expect(w).toHaveLength(3);
    const hoursIn = w.map((x) => Number(x.peak.time.slice(11, 13)));
    expect(hoursIn.some((h) => h >= 5 && h <= 7)).toBe(true);
    expect(hoursIn.some((h) => h >= 19 && h <= 21)).toBe(true);
    for (const x of w) expect(x.summary).toMatch(/Good because|No standout/);
  });
});

describe('moon', () => {
  it('knows a full moon', () => {
    // Full moon on 2024-01-25 17:54 UTC
    const m = moonPhase(new Date(Date.UTC(2024, 0, 25, 18)));
    expect(m.name).toBe('Full moon');
    expect(m.illumination).toBeGreaterThan(0.97);
  });
});
