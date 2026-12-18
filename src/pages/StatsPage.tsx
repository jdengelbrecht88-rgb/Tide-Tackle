import { useState } from 'react';
import { useCatches } from '../lib/records';
import { formatTime, todayMelbourne } from '../lib/time';
import { speciesOf } from '../lib/bests';
import StatsRecords from './StatsRecords';
import StatsInsights from './StatsInsights';
import TrackerPage from './TrackerPage';

export type StatsView = 'overview' | 'records' | 'tracker' | 'insights';

export function StatsNav({ view }: { view: StatsView }) {
  const tabs: Array<[StatsView, string, string]> = [
    ['overview', '#/stats', 'Overview'],
    ['records', '#/stats/records', 'Records'],
    ['tracker', '#/stats/tracker', 'Tracker'],
    ['insights', '#/stats/insights', 'What works'],
  ];
  return (
    <nav className="seg seg-3 seg-4" aria-label="Stats view">
      {tabs.map(([v, href, label]) => (
        <a key={v} href={href} className={view === v ? 'on' : ''} aria-current={view === v ? 'page' : undefined}>{label}</a>
      ))}
    </nav>
  );
}

/** Wind bands used by the stats view (km/h). */
const WIND_BANDS = [
  { label: '0–10 km/h', max: 10 },
  { label: '10–20 km/h', max: 20 },
  { label: '20–30 km/h', max: 30 },
  { label: '30+ km/h', max: Infinity },
];

interface Bar {
  label: string;
  value: number;
}

export default function StatsPage({ view = 'overview' }: { view?: StatsView }) {
  const catches = useCatches();
  if (view === 'records') return <StatsRecords />;
  if (view === 'insights') return <StatsInsights />;
  if (view === 'tracker') return <TrackerPage />;
  return <StatsOverview catches={catches} />;
}

function StatsOverview({ catches }: { catches: ReturnType<typeof useCatches> }) {

  const bySpecies = new Map<string, number>();
  const byHour = Array.from({ length: 24 }, () => 0);
  const byWind = WIND_BANDS.map(() => 0);
  let noWind = 0;
  for (const c of catches) {
    const sp = speciesOf(c);
    bySpecies.set(sp, (bySpecies.get(sp) ?? 0) + 1);
    byHour[Number(c.dateTime.slice(11, 13))]++;
    const w = c.conditions?.windKmh;
    if (w == null) noWind++;
    else byWind[WIND_BANDS.findIndex((b) => w < b.max)]++;
  }

  const speciesBars: Bar[] = [...bySpecies.entries()].sort((a, b) => b[1] - a[1]).map(([label, value]) => ({ label, value }));
  const hourBars: Bar[] = byHour.map((value, h) => ({ label: formatTime(`T${String(h).padStart(2, '0')}:00`), value }));
  const windBars: Bar[] = WIND_BANDS.map((b, i) => ({ label: b.label, value: byWind[i] }));

  const month = todayMelbourne().slice(0, 7);
  const thisMonth = catches.filter((c) => c.dateTime.startsWith(month));
  const monthSpecies = new Set(thisMonth.map(speciesOf)).size;
  const topHour = byHour.indexOf(Math.max(...byHour));

  return (
    <div className="viz-root">
      <h1>Stats</h1>
      <StatsNav view="overview" />
      {catches.length === 0 ? (
        <p className="muted">Log some catches and your patterns will show up here.</p>
      ) : (
        <>
          <section className="stat-tiles">
            <div className="card tile">
              <div className="muted small">Total catches</div>
              <div className="hero">{catches.length}</div>
            </div>
            <div className="card tile">
              <div className="muted small">Species</div>
              <div className="hero">{bySpecies.size}</div>
            </div>
            <div className="card tile">
              <div className="muted small">Best hour</div>
              <div className="hero">{formatTime(`T${String(topHour).padStart(2, '0')}:00`)}</div>
            </div>
            <div className="card tile">
              <div className="muted small">This month</div>
              <div className="hero">{thisMonth.length}</div>
              {thisMonth.length > 0 && <div className="muted small">{monthSpecies} species</div>}
            </div>
          </section>

          <ChartCard title="Catches by species" bars={speciesBars} />

          <ChartCard title="Catches by hour of day" caption="Hour the fish was landed (local time)." bars={hourBars} columns />

          <ChartCard
            title="Catches by wind speed"
            caption={noWind ? `${noWind} catch${noWind === 1 ? '' : 'es'} without attached wind data not shown.` : 'Wind at the hour of the catch.'}
            bars={windBars}
          />
        </>
      )}
    </div>
  );
}

function ChartCard({ title, caption, bars, columns }: { title: string; caption?: string; bars: Bar[]; columns?: boolean }) {
  const [table, setTable] = useState(false);
  return (
    <section className="card chart-card">
      <div className="chart-head">
        <h2>{title}</h2>
        <button className="btn small-btn" onClick={() => setTable((t) => !t)} aria-pressed={table}>
          {table ? 'Chart' : 'Table'}
        </button>
      </div>
      {caption && <p className="muted small">{caption}</p>}
      {table ? <DataTable bars={bars} /> : columns ? <Columns bars={bars} /> : <HBars bars={bars} />}
    </section>
  );
}

function DataTable({ bars }: { bars: Bar[] }) {
  return (
    <table className="data-table">
      <tbody>
        {bars.map((b) => (
          <tr key={b.label}>
            <th scope="row">{b.label}</th>
            <td>{b.value}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function HBars({ bars }: { bars: Bar[] }) {
  const max = Math.max(1, ...bars.map((b) => b.value));
  return (
    <ul className="hbars">
      {bars.map((b) => (
        <li key={b.label} title={`${b.label}: ${b.value}`}>
          <span className="hbar-label">{b.label}</span>
          <span className="hbar-track">
            <span className="hbar-fill" style={{ width: `${(b.value / max) * 100}%` }} />
          </span>
          <span className="hbar-value">{b.value}</span>
        </li>
      ))}
    </ul>
  );
}

function Columns({ bars }: { bars: Bar[] }) {
  const max = Math.max(1, ...bars.map((b) => b.value));
  const [hover, setHover] = useState<number | null>(null);
  return (
    <div className="columns-wrap">
      <div className="col-tooltip" aria-live="polite">
        {hover != null ? `${bars[hover].label}: ${bars[hover].value} catch${bars[hover].value === 1 ? '' : 'es'}` : 'Tap a bar for details'}
      </div>
      <div className="columns" role="img" aria-label="Catches by hour of day">
        {bars.map((b, i) => (
          <button
            key={b.label}
            className={`col${hover === i ? ' on' : ''}`}
            onMouseEnter={() => setHover(i)}
            onFocus={() => setHover(i)}
            onClick={() => setHover(i)}
            aria-label={`${b.label}: ${b.value}`}
          >
            <span className="col-fill" style={{ height: `${(b.value / max) * 100}%` }} />
          </button>
        ))}
      </div>
      <div className="col-axis muted small" aria-hidden>
        <span>12am</span>
        <span>6am</span>
        <span>12pm</span>
        <span>6pm</span>
        <span>11pm</span>
      </div>
    </div>
  );
}
