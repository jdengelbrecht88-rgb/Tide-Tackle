import { describe, expect, it } from 'vitest';
import { deriveTideEvents, tideDirection } from './tides';
import { scoreAll, tideFactor } from './biteScore';
import type { DayAstro, HourConditions } from '../types';

// Real Open-Meteo sea_level_height_msl near St Kilda, 18 Dec 2026, 00:00–23:00.
const LEVELS = [-0.45, -0.34, -0.15, 0.13, 0.44, 0.65, 0.69, 0.58, 0.38, 0.11, -0.19, -0.41, -0.5, -0.47, -0.36, -0.17, 0.09, 0.31, 0.4, 0.33, 0.19, 0.0, -0.23, -0.42];
const hours: HourConditions[] = LEVELS.map((m, h) => ({
  time: `2026-12-18T${String(h).padStart(2, '0')}:00`,
  temperatureC: 20,
  windKmh: 10,
  windGustKmh: 15,
  windDirDeg: 180,
  precipMm: 0,
  pressureHpa: 1015,
  waveHeightM: 0.3,
  wavePeriodS: 5,
  tideHeightM: m,
}));

describe('tides from a sea-level curve', () => {
  const events = deriveTideEvents(hours);

  it('finds the highs and lows, between whole hours', () => {
    expect(events.map((e) => e.type)).toEqual(['high', 'low', 'high']);
    expect(events[0].time).toBe('2026-12-18T05:45'); // 0.65, 0.69, 0.58 -> peak leans towards 5am
    expect(events[0].heightM).toBeGreaterThanOrEqual(0.69);
    expect(events[1].time.slice(11, 13)).toBe('12');
    expect(events[2].time.slice(11, 13)).toBe('18');
  });

  it('knows rising from falling', () => {
    expect(tideDirection(hours, 3)).toBe('rising');
    expect(tideDirection(hours, 9)).toBe('falling');
    expect(tideDirection(hours, 23)).toBe('falling');
  });

  it('scores slack water below a running tide', () => {
    const slack = tideFactor('2026-12-18T12:00', events)!;
    const running = tideFactor('2026-12-18T09:00', events)!;
    expect(slack.value).toBeLessThan(running.value);
    expect(slack.text).toMatch(/Slack/);
    expect(running.text).toMatch(/Falling tide towards low/);
    expect(tideFactor('2026-12-18T09:00', [])).toBeNull();
  });

  it('adds a tide factor only when there are tide times', () => {
    const day: DayAstro = { date: '2026-12-18', sunrise: '2026-12-18T05:54', sunset: '2026-12-18T20:38' };
    const withTide = scoreAll(hours, [day], undefined, events);
    const without = scoreAll(hours, [day]);
    expect(withTide[9].factors.map((f) => f.key)).toContain('tide');
    expect(without[9].factors.map((f) => f.key)).not.toContain('tide');
    for (const s of withTide) expect(s.score).toBeGreaterThanOrEqual(0), expect(s.score).toBeLessThanOrEqual(100);
  });
});
