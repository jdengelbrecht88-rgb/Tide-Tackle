import { describe, expect, it } from 'vitest';
import { runoffFactor, springIndex, swellFactor, tideFactor } from './biteScore';
import { rolling72 } from '../api/openMeteo';
import { localToMs } from './time';
import type { TideEvent } from '../types';

describe('tide strength', () => {
  // Full moon 5 Dec 2025 (~10:14 Melbourne); first quarter 28 Nov 2025.
  it('is biggest a day or two after full moon, smallest around the quarter moon', () => {
    expect(springIndex(localToMs('2025-12-06T12:00'))).toBeGreaterThan(0.95);
    expect(springIndex(localToMs('2025-11-29T12:00'))).toBeLessThan(0.1);
  });

  const tides: TideEvent[] = [
    { time: '2025-12-06T06:00', type: 'low', heightM: -0.6 },
    { time: '2025-12-06T12:10', type: 'high', heightM: 0.7 },
    { time: '2025-11-29T06:00', type: 'low', heightM: -0.2 },
    { time: '2025-11-29T12:10', type: 'high', heightM: 0.2 },
  ].sort((a, b) => a.time.localeCompare(b.time)) as TideEvent[];

  it('scores a running spring tide above a running neap tide, with the range', () => {
    const spring = tideFactor('2025-12-06T09:00', tides)!;
    const neap = tideFactor('2025-11-29T09:00', tides)!;
    expect(spring.value).toBeGreaterThan(0.95);
    expect(neap.value).toBeLessThan(0.7);
    expect(spring.text).toContain('big spring tide (1.3 m range)');
    expect(neap.text).toContain('small neap tide (0.4 m range)');
  });

  it('still scores slack water low whatever the moon', () => {
    expect(tideFactor('2025-12-06T11:45', tides)!.value).toBe(0.4);
  });
});

describe('swell by spot type', () => {
  it('beaches like some wash, not flat or big surf', () => {
    expect(swellFactor(0.2, 'beach')!.value).toBe(0.75);
    expect(swellFactor(1, 'beach')!.value).toBe(1);
    expect(swellFactor(2, 'beach')!.value).toBeCloseTo(0.5);
    expect(swellFactor(3, 'beach')!.value).toBe(0);
  });
  it('piers like it calm', () => {
    expect(swellFactor(0.3, 'pier')!.value).toBe(1);
    expect(swellFactor(1.3, 'pier')!.value).toBeCloseTo(0.5);
    expect(swellFactor(2.2, 'pier')!.value).toBe(0);
  });
  it('is left out for rivers or without wave data', () => {
    expect(swellFactor(1, 'river')).toBeNull();
    expect(swellFactor(null, 'beach')).toBeNull();
    expect(swellFactor(1, undefined)).toBeNull();
  });
});

describe('river run-off', () => {
  it('rewards some fresh rain, not floods', () => {
    expect(runoffFactor(1, 'river')!.value).toBe(0.75);
    expect(runoffFactor(12, 'river')!.value).toBe(1);
    expect(runoffFactor(40, 'river')!.value).toBe(0.55);
    expect(runoffFactor(80, 'river')!.value).toBe(0.15);
  });
  it('only applies to rivers', () => {
    expect(runoffFactor(12, 'beach')).toBeNull();
    expect(runoffFactor(null, 'river')).toBeNull();
  });
  it('sums the last 72 hours', () => {
    const times = Array.from({ length: 80 }, (_, i) => `t${i}`);
    const mm = times.map((_, i) => (i < 10 ? 2 : 0)); // 20 mm in the first 10 hours
    const m = rolling72(times, mm);
    expect(m.has('t70')).toBe(false); // not a full 72 h yet
    expect(m.get('t71')).toBe(20);
    expect(m.get('t79')).toBe(4); // hours 8 and 9 still inside the window
  });
});
