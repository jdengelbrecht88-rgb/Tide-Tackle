/** Moon phase from a known new moon and the mean synodic month. Accurate to within ~1 day — fine for fishing. */
const SYNODIC = 29.530588853;
const KNOWN_NEW_MOON_MS = Date.UTC(2000, 0, 6, 18, 14);

export interface MoonPhase {
  ageDays: number; // 0..29.53
  fraction: number; // 0..1 through the cycle
  illumination: number; // 0..1
  name: string;
  emoji: string;
}

export function moonPhase(date: Date): MoonPhase {
  const days = (date.getTime() - KNOWN_NEW_MOON_MS) / 86400000;
  const age = ((days % SYNODIC) + SYNODIC) % SYNODIC;
  const fraction = age / SYNODIC;
  const illumination = (1 - Math.cos(2 * Math.PI * fraction)) / 2;
  const idx = Math.round(fraction * 8) % 8;
  const names = [
    'New moon',
    'Waxing crescent',
    'First quarter',
    'Waxing gibbous',
    'Full moon',
    'Waning gibbous',
    'Last quarter',
    'Waning crescent',
  ];
  // Southern-hemisphere view is mirrored, but the standard emoji are understood everywhere.
  const emoji = ['🌑', '🌒', '🌓', '🌔', '🌕', '🌖', '🌗', '🌘'];
  return { ageDays: age, fraction, illumination, name: names[idx], emoji: emoji[idx] };
}
