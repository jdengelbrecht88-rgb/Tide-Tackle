import { useEffect, useRef, useState } from 'react';
import { useCatches, useSpots } from '../lib/records';
import { MIN_CATCHES, needsBackfill, whatWorks, type Factor } from '../lib/insights';
import { backfillCatches, type BackfillProgress } from '../lib/backfill';
import { placeOf } from '../lib/place';
import { StatsNav } from './StatsPage';

export default function StatsInsights() {
  const catches = useCatches();
  const spots = useSpots();
  const insights = whatWorks(catches);
  const missing = catches.filter((c) => needsBackfill(c) && placeOf(c, spots)).length;
  // Keep the card up once started, so its "Done" message stays after the last one is filled in.
  const [started, setStarted] = useState(false);

  return (
    <div className="viz-root">
      <h1>Stats</h1>
      <StatsNav view="insights" />
      <p className="muted small">
        Patterns in the tide, wind, time of day, water temperature and moon when you caught each species. It only knows when
        you caught fish (not the trips where you didn’t), so treat it as a hint, not a rule.
      </p>

      {(missing > 0 || started) && <BackfillCard count={missing} onStart={() => setStarted(true)} />}

      {insights.length === 0 ? (
        <section className="card">
          <h2>Not enough catches yet</h2>
          <p className="small">Log at least {MIN_CATCHES} of a species and patterns will show up here.</p>
        </section>
      ) : (
        <ul className="list">
          {insights.map((i) => (
            <li key={i.species} className="card insight">
              <h2>
                {i.species} <span className="muted small">· {i.catches} catches</span>
              </h2>
              <p className={i.sentence ? 'insight-line' : 'muted small'}>
                {i.sentence ?? 'No clear pattern yet. Each one is spread out; see the details.'}
              </p>
              <details>
                <summary className="small">Details</summary>
                {i.factors.map((f) => (
                  <FactorRow key={f.key} f={f} />
                ))}
              </details>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function FactorRow({ f }: { f: Factor }) {
  if (f.known === 0) {
    return (
      <div className="factor">
        <div className="factor-title small">{f.title}</div>
        <div className="muted small">Not recorded for these catches.</div>
      </div>
    );
  }
  const max = Math.max(...f.buckets.map((b) => b.count));
  return (
    <div className="factor">
      <div className="factor-title small">
        {f.title} <span className="muted">({f.known} with data)</span>
      </div>
      <ul className="hbars">
        {f.buckets.map((b) => (
          <li key={b.label} title={`${b.label}: ${b.count}`}>
            <span className="hbar-label">{b.label}</span>
            <span className="hbar-track">
              <span className={`hbar-fill${f.standout?.label === b.label ? ' standout' : ''}`} style={{ width: `${(b.count / max) * 100}%` }} />
            </span>
            <span className="hbar-value">{b.count}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function BackfillCard({ count, onStart }: { count: number; onStart: () => void }) {
  const catches = useCatches();
  const spots = useSpots();
  const [progress, setProgress] = useState<BackfillProgress | null>(null);
  const [running, setRunning] = useState(false);
  const signal = useRef({ cancelled: false });
  useEffect(() => () => void (signal.current.cancelled = true), []);

  const run = async () => {
    signal.current = { cancelled: false };
    onStart();
    setRunning(true);
    await backfillCatches(catches, spots, setProgress, signal.current);
    setRunning(false);
  };

  return (
    <section className="card">
      <h2>Fill in older catches</h2>
      {running && progress ? (
        <p className="small" role="status">
          Looking up {progress.done} of {progress.total}…
        </p>
      ) : progress && !running ? (
        <p className="small" role="status">
          Done. {progress.done - progress.failed} updated{progress.failed ? `, ${progress.failed} couldn’t be looked up (try again with signal)` : ''}.
        </p>
      ) : (
        <p className="small">
          {count} older catch{count === 1 ? ' is' : 'es are'} missing tide, moon or water temperature. Look them up now (needs signal; catches
          older than about 3 months get the moon and time of day, but no tide or water temperature).
        </p>
      )}
      {!running && count > 0 && (
        <button className="btn primary" onClick={() => void run()} disabled={!navigator.onLine}>
          Fill them in
        </button>
      )}
    </section>
  );
}
