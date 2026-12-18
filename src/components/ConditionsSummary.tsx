import type { CatchEntry } from '../types';
import { TIDE_LABEL, TIME_LABEL, moonAt } from '../lib/catchContext';
import { compass, formatTime } from '../lib/time';

/** One-line chips: tide, moon, time of day, wind, water and air temperature, waves, pressure. */
export default function ConditionsSummary({ c }: { c: Pick<CatchEntry, 'conditions' | 'context' | 'dateTime'> }) {
  const k = c.conditions;
  const x = c.context;
  const moon = moonAt(c.dateTime);
  const chips: Array<[string, string]> = [];
  if (x?.tide) chips.push(['🌊', TIDE_LABEL[x.tide]]);
  chips.push([moon.emoji, moon.name]);
  if (x) {
    const light = x.timeOfDay === 'dawn' && x.sunrise ? ` (sunrise ${formatTime(x.sunrise)})` : x.timeOfDay === 'dusk' && x.sunset ? ` (sunset ${formatTime(x.sunset)})` : '';
    chips.push(['🕓', `${TIME_LABEL[x.timeOfDay]}${light}`]);
  }
  if (k?.windKmh != null) chips.push(['💨', `${Math.round(k.windKmh)} km/h ${compass(k.windDirDeg)}`]);
  if (k?.seaTempC != null) chips.push(['🌡️', `Water ${k.seaTempC.toFixed(1)}°C`]);
  if (k?.temperatureC != null) chips.push(['☀️', `Air ${Math.round(k.temperatureC)}°C`]);
  if (k?.waveHeightM != null) chips.push(['〰️', `Waves ${k.waveHeightM.toFixed(1)} m`]);
  if (k?.pressureHpa != null) chips.push(['⏲️', `${Math.round(k.pressureHpa)} hPa`]);
  return (
    <ul className="cond-chips">
      {chips.map(([icon, text]) => (
        <li key={text} className="chip">
          <span aria-hidden>{icon}</span> {text}
        </li>
      ))}
    </ul>
  );
}
