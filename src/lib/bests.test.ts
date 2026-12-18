import { describe, expect, it } from 'vitest';
import { firsts, personalBests, yearSummary, yearsWithCatches } from './bests';
import type { CatchEntry, Spot } from '../types';

const spots: Spot[] = [
  { id: 'rye', name: 'Rye Pier', lat: -38.37, lon: 144.82, type: 'pier', targetSpecies: [], notes: '' },
  { id: 'kb', name: 'Kerferd Rd Pier', lat: -37.84, lon: 144.95, type: 'pier', targetSpecies: [], notes: '' },
];

let n = 0;
function c(species: string, dateTime: string, lengthCm: number | null = null, weightKg: number | null = null, spotId = 'rye', baitRig = ''): CatchEntry {
  return { id: String(n++), dateTime, spotId, species, lengthCm, weightKg, baitRig, notes: '', photoId: null, conditions: null };
}

const log = [
  c('Pinkie', '2025-11-02T06:00', 32, 0.6, 'kb', 'Pilchard'),
  c('Flathead', '2025-12-24T08:00', 38, null),
  c('Snapper', '2026-01-10T19:30', 61, 3.4, 'rye', 'pilchard'),
  c('Snapper', '2026-01-10T20:15', 45, 1.5, 'rye', 'Squid strip'),
  c('Calamari', '2026-03-05T07:00', null, 0.8, 'kb'),
  c('Gurnard', '2026-03-06T07:00', 22, null, 'kb'),
];

describe('personal bests', () => {
  it('groups aliases and finds the biggest of each', () => {
    const pb = personalBests(log);
    expect(pb[0].name).toBe('Snapper');
    expect(pb[0].count).toBe(3);
    expect(pb[0].bestLength?.lengthCm).toBe(61);
    expect(pb[0].bestWeight?.weightKg).toBe(3.4);
    expect(pb[0].first.dateTime).toBe('2025-11-02T06:00');
    expect(pb.find((s) => s.name === 'Calamari')?.bestLength).toBeNull();
  });

  it('lists firsts newest first', () => {
    expect(firsts(log).map((f) => f.species)).toEqual(['Gurnard', 'Calamari', 'Sand Flathead', 'Snapper']);
  });
});

describe('year summary', () => {
  it('sums up a year', () => {
    expect(yearsWithCatches(log)).toEqual([2026, 2025]);
    const y = yearSummary(log, 2026, spots);
    expect(y.catches).toBe(4);
    expect(y.daysFished).toBe(3);
    expect(y.species[0]).toEqual({ name: 'Snapper', count: 2 });
    // Snapper and Flathead were first caught in 2025, so they're not new in 2026.
    expect(y.newSpecies.map((s) => s.species)).toEqual(['Calamari', 'Gurnard']);
    expect(y.longest?.lengthCm).toBe(61);
    expect(y.heaviest?.weightKg).toBe(3.4);
    expect(y.bestMonth).toBe(0);
    expect(y.byMonth[2]).toBe(2);
    expect(y.topSpots).toEqual([{ name: 'Kerferd Rd Pier', count: 2 }, { name: 'Rye Pier', count: 2 }]);
    expect(y.topBaits[0]).toEqual({ name: 'pilchard', count: 1 });
    expect(y.bestDay).toEqual({ date: '2026-01-10', count: 2 });
  });

  it('handles a year without catches', () => {
    const y = yearSummary(log, 2024, spots);
    expect(y.catches).toBe(0);
    expect(y.bestMonth).toBeNull();
    expect(y.longest).toBeNull();
    expect(y.bestDay).toBeNull();
  });
});
