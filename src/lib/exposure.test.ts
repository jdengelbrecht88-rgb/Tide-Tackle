import { describe, expect, it } from 'vitest';
import { DIRECTIONS, RING_KM, describeOpenWater, exposureFor, exposureFromElevations, samplePoints } from './exposure';
import { windFactor } from './biteScore';
import { BITE_CONFIG } from '../config/biteScore.config';

/** Build elevations from a per-direction pattern like '~~#~' (~ water, # land). */
const elev = (pattern: string[]) => pattern.flatMap((p) => [...p].map((c) => (c === '~' ? 0 : 5)));

// Real lookup for St Kilda Pier (Dec 2026): land to the N–E, open bay S–W.
const ST_KILDA = ['####', '####', '####', '####', '####', '####', '~###', '~~#~', '~~~~', '~~~~', '~~~~', '~~~~', '~~~~', '~~~~', '~~~#', '~###'];

describe('wind shelter', () => {
  it('samples 16 directions × 4 rings, north first', () => {
    const pts = samplePoints(-38, 145);
    expect(pts).toHaveLength(DIRECTIONS * RING_KM.length);
    expect(pts[0].lat).toBeGreaterThan(-38); // 400 m north
    expect(pts[0].lon).toBeCloseTo(145, 4);
    expect(pts[4 * 4].lon).toBeGreaterThan(145); // east
  });

  it('counts open water out to the first land', () => {
    const dirs = exposureFromElevations(elev(ST_KILDA))!;
    expect(dirs[0]).toBe(0); // N: land
    expect(dirs[7]).toBe(0.5); // SSE: ~~#~ stops at the land
    expect(dirs[8]).toBe(1); // S: open water
    expect(dirs[14]).toBe(0.75); // NW
  });

  it('gives up (null) when there is no water anywhere, e.g. an inland lake', () => {
    expect(exposureFromElevations(elev(Array(16).fill('####')))).toBeNull();
    expect(exposureFromElevations([1, 2, 3])).toBeNull();
  });

  it('reads exposure for a wind direction, smoothed across neighbours', () => {
    const dirs = exposureFromElevations(elev(ST_KILDA))!;
    expect(exposureFor(dirs, 0)).toBeLessThan(0.1); // northerly: off the land
    expect(exposureFor(dirs, 225)).toBeGreaterThan(0.95); // south-westerly: across the bay
    const se = exposureFor(dirs, 135);
    expect(se).toBeGreaterThan(0);
    expect(se).toBeLessThan(0.5);
  });

  it('describes the open-water side', () => {
    expect(describeOpenWater(exposureFromElevations(elev(ST_KILDA))!)).toBe('SSE to NW');
    expect(describeOpenWater(Array(16).fill(1))).toBe('all round');
    // A run that wraps past north
    const rye = ['~~~~', '~~~~', '~~~~', '~~~~', '~~~#', '~###', '####', '####', '####', '####', '###~', '####', '~###', '~~~~', '~~~~', '~~~~'];
    expect(describeOpenWater(exposureFromElevations(elev(rye))!)).toBe('WNW to E');
  });

  it('counts wind off the land for less, wind across open water in full', () => {
    const plain = windFactor(30, BITE_CONFIG);
    const sheltered = windFactor(30, BITE_CONFIG, { exposure: 0, from: 'N' });
    const exposed = windFactor(30, BITE_CONFIG, { exposure: 1, from: 'SW' });
    expect(exposed.value).toBeCloseTo(plain.value);
    expect(sheltered.value).toBe(1); // 30 km/h × 0.5 = 15, under the 20 km/h ideal
    expect(sheltered.text).toContain('sheltered');
    expect(exposed.text).toContain('open water');
  });
});
