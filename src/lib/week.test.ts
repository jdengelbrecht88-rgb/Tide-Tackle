import { describe, expect, it } from 'vitest';
import { dayWarnings, planWeek, windowLabel } from './week';
import type { Forecast, HourConditions, Spot } from '../types';

const pier: Spot = { id: 'p', name: 'Rye Pier', lat: -38.37, lon: 144.82, type: 'pier', targetSpecies: [], notes: '' };
const beach: Spot = { id: 'b', name: 'Gunnamatta', lat: -38.45, lon: 144.86, type: 'beach', targetSpecies: [], notes: '' };

function hour(time: string, o: Partial<HourConditions> = {}): HourConditions {
  return {
    time, temperatureC: 20, windKmh: 10, windGustKmh: 15, windDirDeg: 0, precipMm: 0, pressureHpa: 1015,
    waveHeightM: 0.4, wavePeriodS: 8, ...o,
  };
}

/** Two days of hourly data; `tweak` adjusts any hour. */
function forecast(spot: Spot, tweak: (time: string) => Partial<HourConditions> = () => ({})): Forecast {
  const hours: HourConditions[] = [];
  for (const d of ['2026-12-19', '2026-12-20']) {
    for (let h = 0; h < 24; h++) {
      const time = `${d}T${String(h).padStart(2, '0')}:00`;
      hours.push(hour(time, tweak(time)));
    }
  }
  return {
    spotId: spot.id, fetchedAt: 0, hours, tides: [], marineAvailable: true, tideSource: null,
    days: [
      { date: '2026-12-19', sunrise: '2026-12-19T05:55', sunset: '2026-12-19T20:40' },
      { date: '2026-12-20', sunrise: '2026-12-20T05:56', sunset: '2026-12-20T20:41' },
    ],
  };
}

describe('week warnings', () => {
  it('flags wind, swell and rain, and says when', () => {
    const t = (h: number) => `2026-12-19T${String(h).padStart(2, '0')}:00`;
    expect(dayWarnings([hour(t(13), { windKmh: 32, windGustKmh: 40 }), hour(t(14), { windKmh: 31 }), hour(t(15))])).toEqual([
      { level: 'tough', text: 'Strong wind 1–3pm: 32 km/h, gusts to 40' },
    ]);
    expect(dayWarnings([hour(t(9)), hour(t(10), { windKmh: 25, windGustKmh: 65 })])[0]).toEqual({ level: 'unsafe', text: 'Dangerous wind 10–11am: 25 km/h, gusts to 65' });
    expect(dayWarnings([hour(t(6), { waveHeightM: 2.8 })])[0]).toMatchObject({ level: 'unsafe' });
    expect(dayWarnings([hour(t(6), { waveHeightM: 1.7 })])[0].text).toBe('Rough water 6–7am: waves to 1.7 m');
    expect(dayWarnings([hour(t(16), { precipMm: 5 })])[0].text).toBe('Heavy rain 4–5pm: 5 mm');
    expect(dayWarnings([hour(t(6))])).toEqual([]);
  });

  it('labels windows', () => {
    expect(windowLabel({ start: '2026-12-19T06:00', end: '2026-12-19T08:00' })).toBe('6–9am');
    expect(windowLabel({ start: '2026-12-19T11:00', end: '2026-12-19T13:00' })).toBe('11am–2pm');
    expect(windowLabel({ start: '2026-12-19T19:00', end: '2026-12-19T20:00' })).toBe('7–9pm');
  });
});

describe('plan the week', () => {
  it('picks the best window and skips past hours', () => {
    const plan = planWeek([{ spot: pier, forecast: forecast(pier) }], '2026-12-19T12:30');
    expect(plan.days.map((d) => d.date)).toEqual(['2026-12-19', '2026-12-20']);
    // This afternoon only: the morning has gone, so it's the evening bite.
    expect((plan.days[0].best?.window?.start ?? '') >= '2026-12-19T12:00').toBe(true);
    expect(plan.top?.spot.name).toBe('Rye Pier');
  });

  it('never picks an unsafe day as the best of the week', () => {
    // The beach is calmer on paper (lighter wind) but has a dangerous swell on the 20th;
    // the pier is too windy on the 19th.
    const p = forecast(pier, (t) => (t.startsWith('2026-12-19') ? { windKmh: 45, windGustKmh: 70 } : { windKmh: 18 }));
    const b = forecast(beach, (t) => (t.startsWith('2026-12-20') ? { waveHeightM: 3.1, windKmh: 5 } : { windKmh: 25 }));
    const plan = planWeek([{ spot: pier, forecast: p }, { spot: beach, forecast: b }], '2026-12-19T00:00');
    const sat = plan.days[0];
    expect(sat.best?.spot.name).toBe('Gunnamatta');
    expect(sat.spots.find((s) => s.spot.id === 'p')!.warnings[0].level).toBe('unsafe');
    const sun = plan.days[1];
    expect(sun.best?.spot.name).toBe('Rye Pier');
    expect(sun.spots.find((s) => s.spot.id === 'b')!.warnings.some((w) => w.level === 'unsafe')).toBe(true);
    expect(plan.top && plan.top.warnings.some((w) => w.level === 'unsafe')).toBe(false);
  });

  it('gives no window when every hour is unsafe', () => {
    const p = forecast(pier, () => ({ windKmh: 50, windGustKmh: 80 }));
    const plan = planWeek([{ spot: pier, forecast: p }], '2026-12-19T00:00');
    expect(plan.days[0].best).toBeNull();
    expect(plan.top).toBeNull();
  });
});
