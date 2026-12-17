/**
 * All forecast times are requested from Open-Meteo in Australia/Melbourne
 * local time and kept as naive strings "YYYY-MM-DDTHH:MM". We parse them as
 * if they were UTC so arithmetic is consistent regardless of the device's
 * time zone (only differences and wall-clock display matter).
 */
export function localToMs(s: string): number {
  const [d, t = '00:00'] = s.split('T');
  const [y, m, day] = d.split('-').map(Number);
  const [hh, mm] = t.split(':').map(Number);
  return Date.UTC(y, m - 1, day, hh, mm || 0);
}

export function minutesBetween(a: string, b: string): number {
  return (localToMs(a) - localToMs(b)) / 60000;
}

export function formatTime(s: string): string {
  const t = s.split('T')[1] ?? '00:00';
  let [h, m] = t.split(':').map(Number);
  const ampm = h >= 12 ? 'pm' : 'am';
  h = h % 12 || 12;
  return m ? `${h}:${String(m).padStart(2, '0')}${ampm}` : `${h}${ampm}`;
}

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function formatDate(s: string): string {
  const d = new Date(localToMs(s.slice(0, 10)));
  return `${DAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
}

/** Current wall-clock time in Melbourne as "YYYY-MM-DDTHH:MM". */
export function nowMelbourne(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Australia/Melbourne',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date());
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '00';
  return `${get('year')}-${get('month')}-${get('day')}T${get('hour')}:${get('minute')}`;
}

export function todayMelbourne(): string {
  return nowMelbourne().slice(0, 10);
}

export function compass(deg: number | null): string {
  if (deg == null) return '–';
  const pts = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
  return pts[Math.round(deg / 22.5) % 16];
}
