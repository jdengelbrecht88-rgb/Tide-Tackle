import { useState } from 'react';
import { useCatches, useSpots } from '../lib/records';
import { firsts, personalBests, yearSummary, yearsWithCatches } from '../lib/bests';
import { placeName } from '../lib/place';
import { formatDate } from '../lib/time';
import type { CatchEntry } from '../types';
import { StatsNav } from './StatsPage';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const open = (c: CatchEntry) => `#/log/${encodeURIComponent(c.id)}/edit`;
const day = (c: CatchEntry) => `${formatDate(c.dateTime)} ${c.dateTime.slice(0, 4)}`;

export default function StatsRecords() {
  const catches = useCatches();
  const spots = useSpots();
  const years = yearsWithCatches(catches);
  const [year, setYear] = useState<number | null>(null);
  const shownYear = year && years.includes(year) ? year : years[0];

  if (catches.length === 0) {
    return (
      <div className="viz-root">
        <h1>Stats</h1>
        <StatsNav view="records" />
        <p className="muted">Log some catches and your records will show up here.</p>
      </div>
    );
  }

  const pbs = personalBests(catches);
  const firstList = firsts(catches);
  const y = yearSummary(catches, shownYear, spots);
  const maxMonth = Math.max(1, ...y.byMonth);

  return (
    <div className="viz-root">
      <h1>Stats</h1>
      <StatsNav view="records" />

      <section className="card">
        <div className="chart-head">
          <h2>Your {shownYear}</h2>
          {years.length > 1 && (
            <select aria-label="Year" value={shownYear} onChange={(e) => setYear(Number(e.target.value))} className="year-select">
              {years.map((yr) => (
                <option key={yr} value={yr}>{yr}</option>
              ))}
            </select>
          )}
        </div>
        <div className="stat-tiles year-tiles">
          <div className="tile"><div className="muted small">Catches</div><div className="hero">{y.catches}</div></div>
          <div className="tile"><div className="muted small">Species</div><div className="hero">{y.species.length}</div></div>
          <div className="tile"><div className="muted small">Days fished</div><div className="hero">{y.daysFished}</div></div>
          <div className="tile"><div className="muted small">New species</div><div className="hero">{y.newSpecies.length}</div></div>
        </div>
        <ul className="year-facts small">
          {y.longest && (
            <li>📏 Longest: <a href={open(y.longest)}>{y.longest.species}, {y.longest.lengthCm} cm</a> ({day(y.longest)})</li>
          )}
          {y.heaviest && (
            <li>⚖️ Heaviest: <a href={open(y.heaviest)}>{y.heaviest.species}, {y.heaviest.weightKg} kg</a> ({day(y.heaviest)})</li>
          )}
          {y.species[0] && <li>🎣 Most caught: {y.species[0].name} ({y.species[0].count})</li>}
          {y.bestMonth != null && <li>📅 Best month: {MONTHS_LONG[y.bestMonth]} ({y.byMonth[y.bestMonth]} catches)</li>}
          {y.bestDay && <li>🔥 Best day: {formatDate(y.bestDay.date)} with {y.bestDay.count} catches</li>}
          {y.topSpots[0] && <li>📍 Top spot: {y.topSpots.map((s) => `${s.name} (${s.count})`).join(', ')}</li>}
          {y.topBaits[0] && <li>🪝 Top bait: {y.topBaits.map((b) => `${b.name} (${b.count})`).join(', ')}</li>}
          {y.newSpecies.length > 0 && <li>✨ New this year: {y.newSpecies.map((s) => s.species).join(', ')}</li>}
        </ul>
        <div className="month-bars" role="img" aria-label={`Catches per month in ${shownYear}: ${y.byMonth.map((n, i) => `${MONTHS[i]} ${n}`).join(', ')}`}>
          {y.byMonth.map((n, i) => (
            <div key={i} className="month-bar" title={`${MONTHS[i]}: ${n}`}>
              <span className="month-fill" style={{ height: `${(n / maxMonth) * 100}%` }} />
              <span className="month-label">{MONTHS[i][0]}</span>
            </div>
          ))}
        </div>
      </section>

      <section className="card">
        <h2>Personal bests</h2>
        <p className="muted small">Your biggest of each species. Tap one to open the catch.</p>
        <table className="data-table pb-table">
          <thead>
            <tr>
              <th scope="col">Species</th>
              <th scope="col">Longest</th>
              <th scope="col">Heaviest</th>
              <th scope="col">Caught</th>
            </tr>
          </thead>
          <tbody>
            {pbs.map((s) => (
              <tr key={s.name}>
                <th scope="row">{s.name}</th>
                <td>{s.bestLength ? <a href={open(s.bestLength)}>{s.bestLength.lengthCm} cm</a> : '–'}</td>
                <td>{s.bestWeight ? <a href={open(s.bestWeight)}>{s.bestWeight.weightKg} kg</a> : '–'}</td>
                <td>{s.count}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="card">
        <h2>Firsts</h2>
        <p className="muted small">The first time you caught each species, newest first.</p>
        <ul className="firsts">
          {firstList.map((f) => (
            <li key={f.species}>
              <a href={open(f.first)}>
                <strong>{f.species}</strong>
                <span className="muted small">{day(f.first)} · {placeName(f.first, spots)}</span>
              </a>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
