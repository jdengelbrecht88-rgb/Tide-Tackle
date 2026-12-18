import { placeName } from '../lib/place';
import type { CatchEntry } from '../types';
import { useCatches, useSpots } from '../lib/records';
import { buildTracker, type CaughtSpecies } from '../lib/tracker';
import { SPECIES_GROUPS, TRACKED_SPECIES } from '../config/species';
import { formatDate } from '../lib/time';

export default function TrackerPage() {
  const catches = useCatches();
  const spots = useSpots();
  const { caught, todo, others } = buildTracker(catches, TRACKED_SPECIES);
  const total = TRACKED_SPECIES.length;
  const spotName = (c: CatchEntry) => placeName(c, spots);

  return (
    <>
      <header className="page-head">
        <h1>Species tracker</h1>
        <a className="btn primary" href="#/log/new">+ Add catch</a>
      </header>

      <section className="card">
        <div className="tracker-count">
          <span className="hero">{caught.length}</span>
          <span className="muted big">of {total}</span>
        </div>
        <div>Victorian species caught</div>
        <div className="progress big-progress" aria-label={`${caught.length} of ${total} caught`}>
          <span style={{ width: `${(caught.length / total) * 100}%` }} />
        </div>
        <p className="muted small">
          A species is ticked off automatically the first time you log one. Your personal best length and weight are kept for each.
        </p>
      </section>

      <h2>Caught · {caught.length}</h2>
      {caught.length === 0 && <p className="muted">Nothing yet — log your first catch and it'll be ticked off here.</p>}
      <ul className="list tracker-list">
        {caught.map((c) => (
          <CaughtRow key={c.name} c={c} spotName={spotName} />
        ))}
      </ul>

      <h2>Still to catch · {todo.length}</h2>
      {SPECIES_GROUPS.map((g) => {
        const inGroup = todo.filter((s) => s.group === g);
        if (inGroup.length === 0) return null;
        return (
          <section key={g}>
            <h3 className="tracker-group">{g} · {inGroup.length}</h3>
            <ul className="list tracker-list">
              {inGroup.map((s) => (
                <li key={s.name} className="todo-row">
                  <span className="tick-empty" aria-hidden />
                  <span className="todo-name">{s.name}</span>
                  <span className="muted small">{s.where}</span>
                </li>
              ))}
            </ul>
          </section>
        );
      })}

      {others.length > 0 && (
        <>
          <h2>Other species · {others.length}</h2>
          <p className="muted small">
            Caught but not on the tracker list. Add them to <code>src/config/species.ts</code> to track them, or add an alias if it's another name for a listed fish.
          </p>
          <ul className="list tracker-list">
            {others.map((c) => (
              <CaughtRow key={c.name} c={c} spotName={spotName} />
            ))}
          </ul>
        </>
      )}
    </>
  );
}

function CaughtRow({ c, spotName }: { c: CaughtSpecies; spotName: (c: CatchEntry) => string }) {
  const pb = [c.bestLength && `${c.bestLength.lengthCm} cm`, c.bestWeight && `${c.bestWeight.weightKg} kg`].filter(Boolean).join(' · ');
  return (
    <li className="caught-row">
      <span className="tick-done" aria-hidden>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
          <path d="M5 12l5 5 9-10" />
        </svg>
      </span>
      <span className="caught-main">
        <strong>{c.name}</strong>
        <span className="muted small">
          First: {formatDate(c.first.dateTime)} · {spotName(c.first)}
          {c.count > 1 && ` · ${c.count} caught`}
        </span>
      </span>
      {pb && (
        <span className="caught-pb">
          <span className="muted small">PB</span>
          <strong className="small">{pb}</strong>
        </span>
      )}
    </li>
  );
}
