import { describe, expect, it } from 'vitest';
import { buildContext, tideStage, timeOfDay } from './catchContext';
import { ALL, analyse, whatWorks } from './insights';
import type { CatchEntry, DayAstro, HourConditions, TideEvent, TideStage } from '../types';

const tides: TideEvent[] = [
  { time: '2026-12-18T03:10', type: 'low', heightM: -0.4 },
  { time: '2026-12-18T09:20', type: 'high', heightM: 0.5 },
  { time: '2026-12-18T15:40', type: 'low', heightM: -0.3 },
  { time: '2026-12-18T21:50', type: 'high', heightM: 0.6 },
];
const astro: DayAstro = { date: '2026-12-18', sunrise: '2026-12-18T05:55', sunset: '2026-12-18T20:40' };

describe('catch context', () => {
  it('works out the tide stage', () => {
    expect(tideStage('2026-12-18T06:00', tides)).toBe('rising');
    expect(tideStage('2026-12-18T12:00', tides)).toBe('falling');
    expect(tideStage('2026-12-18T09:00', tides)).toBe('high');
    expect(tideStage('2026-12-18T16:20', tides)).toBe('low');
    expect(tideStage('2026-12-18T12:00', [])).toBeNull();
    // Far outside the known turns: don't guess.
    expect(tideStage('2026-12-19T12:00', tides)).toBeNull();
  });

  it('works out the time of day from sunrise and sunset', () => {
    expect(timeOfDay('2026-12-18T05:20', astro)).toBe('dawn');
    expect(timeOfDay('2026-12-18T06:50', astro)).toBe('dawn');
    expect(timeOfDay('2026-12-18T09:00', astro)).toBe('morning');
    expect(timeOfDay('2026-12-18T14:00', astro)).toBe('afternoon');
    expect(timeOfDay('2026-12-18T21:10', astro)).toBe('dusk');
    expect(timeOfDay('2026-12-18T23:30', astro)).toBe('night');
    expect(timeOfDay('2026-12-18T03:00', astro)).toBe('night');
    // Without sunrise data it guesses by the clock.
    expect(timeOfDay('2026-12-18T06:30')).toBe('dawn');
  });

  it('builds the saved context', () => {
    const x = buildContext('2026-12-18T06:00', tides, astro);
    expect(x.tide).toBe('rising');
    expect(x.timeOfDay).toBe('dawn');
    expect(x.moon).toBeTruthy();
    expect(x.moonIllumination).toBeGreaterThanOrEqual(0);
    expect(x.sunrise).toBe(astro.sunrise);
  });
});

let n = 0;
function c(species: string, tide: TideStage | null, windKmh: number | null, windDirDeg: number | null, dateTime = '2026-12-18T06:00', seaTempC: number | null = null): CatchEntry {
  const conditions: HourConditions = {
    time: dateTime, temperatureC: 20, windKmh, windGustKmh: null, windDirDeg, precipMm: 0, pressureHpa: 1015,
    waveHeightM: null, wavePeriodS: null, seaTempC,
  };
  return {
    id: String(n++), dateTime, spotId: 's', species, lengthCm: null, weightKg: null, baitRig: '', notes: '', photoId: null,
    conditions,
    context: { tide, moon: 'x', moonIllumination: 0, timeOfDay: 'dawn', sunrise: null, sunset: null },
  };
}

describe('what works', () => {
  it('names a clear pattern', () => {
    const whiting = [
      c('King George Whiting', 'rising', 8, 0, undefined, 17.2),
      c('King George Whiting', 'rising', 10, 350, undefined, 16.8),
      c('King George Whiting', 'rising', 6, 10, undefined, 17.5),
      c('King George Whiting', 'falling', 9, 5, undefined, 17.0),
      c('King George Whiting', 'rising', 20, 180, undefined, 18.1),
    ];
    const r = analyse('King George Whiting', whiting);
    expect(r.sentence).toContain('Your King George Whiting bite best');
    expect(r.sentence).toContain('on a rising tide');
    expect(r.sentence).toContain('in light northerlies');
    const tide = r.factors.find((f) => f.key === 'tide')!;
    expect(tide.standout).toMatchObject({ label: 'Rising', count: 4 });
    expect(r.factors.find((f) => f.key === 'water')!.standout?.label).toBe('About 17°C');
  });

  it('stays quiet without a clear pattern or enough catches', () => {
    const mixed = [
      c('Snapper', 'rising', 5, 0, '2026-12-18T09:00'),
      c('Snapper', 'falling', 18, 90, '2026-12-18T14:00'),
      c('Snapper', 'high', 30, 180, '2026-12-18T23:00'),
      c('Snapper', 'low', 15, 270, '2026-12-18T12:30'),
    ].map((x) => ({ ...x, context: { ...x.context!, timeOfDay: timeOfDay(x.dateTime, astro) } }));
    const r = analyse('Snapper', mixed);
    expect(r.factors.find((f) => f.key === 'tide')!.standout).toBeNull();
    expect(r.factors.find((f) => f.key === 'direction')!.standout).toBeNull();
    expect(r.factors.find((f) => f.key === 'time')!.standout).toBeNull();

    // Too few of a species: left out; mixed species get an "all" summary.
    const list = whatWorks([...mixed, c('Flathead', 'rising', 5, 0)]);
    expect(list.map((i) => i.species)).toEqual([ALL, 'Snapper']);
  });

  it('copes with old catches that have no saved context', () => {
    const old = Array.from({ length: 4 }, (_, i) => ({ ...c('Bream', null, null, null, `2026-11-0${i + 1}T06:30`), context: undefined, conditions: null }));
    const r = analyse('Bream', old);
    expect(r.factors.find((f) => f.key === 'tide')!.known).toBe(0);
    expect(r.factors.find((f) => f.key === 'time')!.standout?.label).toBe('Dawn');
  });
});
