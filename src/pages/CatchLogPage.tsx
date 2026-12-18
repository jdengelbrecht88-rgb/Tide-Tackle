import { useMemo, useState } from 'react';
import { speciesOf } from '../lib/bests';
import { useCatches, useSpots } from '../lib/records';
import { KEYS, useStored } from '../lib/storage';
import { useCloud } from '../lib/cloud';
import { useFeed } from '../lib/feed';
import { compass, formatDate, formatTime, todayMelbourne } from '../lib/time';
import type { CatchEntry } from '../types';
import { placeName } from '../lib/place';
import { TIDE_LABEL, moonAt } from '../lib/catchContext';
import { usePhotoUrl } from '../components/usePhotoUrl';

/** Show search and species filters once the log is this long. */
const FILTER_FROM = 8;

export default function CatchLogPage() {
  const catches = useCatches();
  const spots = useSpots();
  const [query, setQuery] = useState('');
  const [species, setSpecies] = useState<string | null>(null);
  const sorted = useMemo(() => [...catches].sort((a, b) => b.dateTime.localeCompare(a.dateTime)), [catches]);

  const speciesCounts = useMemo(() => {
    const m = new Map<string, number>();
    for (const c of sorted) m.set(speciesOf(c), (m.get(speciesOf(c)) ?? 0) + 1);
    return [...m.entries()].sort((x, y) => y[1] - x[1]);
  }, [sorted]);

  const q = query.trim().toLowerCase();
  const shown = sorted.filter(
    (c) =>
      (!species || speciesOf(c) === species) &&
      (!q || [c.species, speciesOf(c), placeName(c, spots), c.baitRig, c.notes].some((t) => t?.toLowerCase().includes(q))),
  );

  // Group into trips: same day, same place.
  const trips: Array<{ key: string; date: string; where: string; items: CatchEntry[] }> = [];
  for (const c of shown) {
    const date = c.dateTime.slice(0, 10);
    const where = placeName(c, spots);
    const last = trips[trips.length - 1];
    if (last && last.date === date && last.where === where) last.items.push(c);
    else trips.push({ key: `${date}|${where}|${c.id}`, date, where, items: [c] });
  }

  const thisYear = todayMelbourne().slice(0, 4);
  return (
    <>
      <header className="page-head">
        <h1>Catch log</h1>
        <a className="btn primary" href="#/log/new">+ Add catch</a>
      </header>
      {sorted.length > 0 && <BackupNudge />}
      {sorted.length === 0 && <p className="muted">No catches yet. Tight lines!</p>}

      {sorted.length >= FILTER_FROM && (
        <div className="log-filter">
          <input type="search" placeholder="Search species, spot, bait, notes" aria-label="Search catches" value={query} onChange={(e) => setQuery(e.target.value)} />
          <div className="chips chip-scroll" role="group" aria-label="Filter by species">
            <button className={`chip chip-btn${species == null ? ' on' : ''}`} aria-pressed={species == null} onClick={() => setSpecies(null)}>
              All {sorted.length}
            </button>
            {speciesCounts.map(([name, n]) => (
              <button key={name} className={`chip chip-btn${species === name ? ' on' : ''}`} aria-pressed={species === name} onClick={() => setSpecies(species === name ? null : name)}>
                {name} {n}
              </button>
            ))}
          </div>
        </div>
      )}
      {sorted.length > 0 && shown.length === 0 && <p className="muted">No catches match.</p>}

      {trips.map((t) => (
        <section key={t.key} className="trip">
          <h2 className="trip-head">
            <span>{formatDate(t.date)}{t.date.slice(0, 4) !== thisYear && ` ${t.date.slice(0, 4)}`} · {t.where}</span>
            <span className="muted">{t.items.length} fish</span>
          </h2>
          <ul className="list">
            {t.items.map((c) => (
              <CatchCard key={c.id} c={c} />
            ))}
          </ul>
        </section>
      ))}
      <p className="footer-link">
        <a href="#/backup">Backup &amp; sync</a>
      </p>
    </>
  );
}

/** Stable colour per species, for catches without a photo. */
const THUMB_COLOURS = ['#2f6f9f', '#3f8f6b', '#9a6b2f', '#7a4f9f', '#9f4f5f', '#2f8f8f', '#6f7f2f', '#8f5f3f'];
function speciesThumb(name: string) {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const words = name.split(/\s+/).filter(Boolean);
  const initials = words.length > 1 ? words[0][0] + words[words.length - 1][0] : (words[0] ?? '?').slice(0, 2);
  return { initials: initials.toUpperCase(), colour: THUMB_COLOURS[h % THUMB_COLOURS.length] };
}

const NUDGE_AFTER_DAYS = 30;

/** Gentle reminder when there's never been a backup, or the last is over a month old. */
function BackupNudge() {
  const [last] = useStored<number | null>(KEYS.lastBackupAt, null);
  const cloud = useCloud();
  if (cloud.userId) return null; // cloud sync is backing things up
  const days = last ? Math.floor((Date.now() - last) / 86_400_000) : null;
  if (days != null && days < NUDGE_AFTER_DAYS) return null;
  return (
    <a className="banner banner-link" href="#/backup">
      <span>
        {days == null ? 'Your catches are only on this phone.' : `Last backup was ${days} days ago.`} <strong>Back up now</strong>
      </span>
      <span aria-hidden>→</span>
    </a>
  );
}

function CatchCard({ c }: { c: CatchEntry }) {
  const photo = usePhotoUrl(c.photoId);
  const shared = useFeed().mySharedCatchIds.includes(c.id);
  const k = c.conditions;
  const moon = moonAt(c.dateTime);
  return (
    <li className="card catch-card">
      <a className="card-link" href={`#/log/${c.id}/edit`}>
        <div className="catch-main">
          {photo ? <img className="thumb" src={photo} alt={c.species} /> : <Initials name={speciesOf(c)} />}
          <div>
            <h2>
              {c.species}
              {shared && <span className="shared-pill">👪 Shared</span>}
            </h2>
            <div className="muted small">
              {formatTime(c.dateTime)}
            </div>
            <div className="small">
              {[c.lengthCm != null && `${c.lengthCm} cm`, c.weightKg != null && `${c.weightKg} kg`, c.baitRig].filter(Boolean).join(' · ')}
            </div>
          </div>
        </div>
        <div className="cond-chips small">
          {c.context?.tide && <span className="chip">🌊 {TIDE_LABEL[c.context.tide]}</span>}
          {k?.windKmh != null && <span className="chip">💨 {Math.round(k.windKmh)} km/h {compass(k.windDirDeg)}</span>}
          <span className="chip">{moon.emoji} {moon.name}</span>
          {!k && !c.context && c.conditionsNote && <span className="muted">{c.conditionsNote}</span>}
        </div>
        {c.notes && <p className="small">{c.notes}</p>}
      </a>
    </li>
  );
}

function Initials({ name }: { name: string }) {
  const t = speciesThumb(name);
  return (
    <div className="thumb placeholder initials" style={{ background: t.colour }} aria-hidden>
      {t.initials}
    </div>
  );
}
