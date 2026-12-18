import { describe, expect, it } from 'vitest';
import { roughArea } from '../config/regions';

describe('roughArea', () => {
  it('names the area without giving away the spot', () => {
    expect(roughArea(-37.8636, 144.9715)).toBe('Port Phillip Bay & Melbourne'); // St Kilda Pier
    expect(roughArea(-37.7995, 144.9)).toBe('Port Phillip Bay & Melbourne'); // Maribyrnong River
    expect(roughArea(-38.147, 144.36)).toBe('Geelong & Bellarine');
    expect(roughArea(-38.37, 145.22)).toBe('Western Port'); // Stony Point
    expect(roughArea(-37.88, 147.98)).toBe('Gippsland Lakes'); // Lakes Entrance area
    expect(roughArea(-38.38, 142.48)).toBe('Warrnambool & Port Fairy');
    expect(roughArea(-36.12, 144.75)).toBe('Murray River (Echuca)');
  });
  it('falls back to Victoria, then to nothing interstate', () => {
    expect(roughArea(-35.5, 141.5)).toBe('Victoria');
    expect(roughArea(-33.86, 151.21)).toBe(''); // Sydney
  });
});
