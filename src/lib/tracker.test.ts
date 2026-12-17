import { describe, expect, it } from 'vitest';
import { buildTracker, matchSpecies } from './tracker';
import { toSuggestion } from '../api/geocode';
import { TRACKED_SPECIES } from '../config/species';
import type { CatchEntry } from '../types';

function c(species: string, dateTime: string, lengthCm: number | null = null, weightKg: number | null = null): CatchEntry {
  return { id: dateTime, dateTime, spotId: 's', species, lengthCm, weightKg, baitRig: '', notes: '', photoId: null, conditions: null };
}

describe('tracker', () => {
  it('matches names and aliases, ignoring case and spacing', () => {
    expect(matchSpecies('snapper', TRACKED_SPECIES)).toBe('Snapper');
    expect(matchSpecies('  Pinkie ', TRACKED_SPECIES)).toBe('Snapper');
    expect(matchSpecies('squid', TRACKED_SPECIES)).toBe('Calamari');
    expect(matchSpecies('Blue Groper', TRACKED_SPECIES)).toBeNull();
    expect(matchSpecies('yellowbelly', TRACKED_SPECIES)).toBe('Golden Perch');
    expect(matchSpecies('Chinook Salmon', TRACKED_SPECIES)).toBe('Chinook Salmon');
  });

  it('ticks off caught species with first catch and personal bests', () => {
    const r = buildTracker(
      [
        c('Snapper', '2026-12-18T06:30', 42, 1.2),
        c('pinkie', '2026-12-01T07:00', 30, null),
        c('Snapper', '2026-12-20T19:00', 58, 2.9),
        c('Blue Groper', '2026-12-05T10:00'),
      ],
      TRACKED_SPECIES,
    );
    expect(r.caught.map((x) => x.name)).toEqual(['Snapper']);
    const snapper = r.caught[0];
    expect(snapper.count).toBe(3);
    expect(snapper.first.dateTime).toBe('2026-12-01T07:00');
    expect(snapper.bestLength?.lengthCm).toBe(58);
    expect(snapper.bestWeight?.weightKg).toBe(2.9);
    expect(r.todo).toHaveLength(TRACKED_SPECIES.length - 1);
    expect(r.others.map((x) => x.name)).toEqual(['Blue Groper']);
  });
});

describe('place suggestions', () => {
  it('uses a named pier and adds the suburb', () => {
    expect(toSuggestion({ name: 'Pier', category: 'man_made', type: 'pier', address: { suburb: 'Altona' } })).toEqual({
      name: 'Pier (Altona)',
      type: 'pier',
    });
    expect(toSuggestion({ name: 'St Kilda Pier', category: 'man_made', type: 'pier', address: { suburb: 'St Kilda' } })).toEqual({
      name: 'St Kilda Pier',
      type: 'pier',
    });
  });

  it('recognises beaches and rivers', () => {
    expect(toSuggestion({ name: 'Brighton Beach', category: 'natural', type: 'beach', address: {} })?.type).toBe('beach');
    expect(toSuggestion({ name: 'Maribyrnong River', category: 'waterway', type: 'river', address: {} })?.type).toBe('river');
  });

  it('falls back to "near <suburb>" when the point has no name', () => {
    expect(toSuggestion({ category: 'highway', type: 'footway', address: { suburb: 'Elwood' } })).toEqual({
      name: 'Spot near Elwood',
      type: null,
    });
    expect(toSuggestion({ address: {} })).toBeNull();
  });
});
