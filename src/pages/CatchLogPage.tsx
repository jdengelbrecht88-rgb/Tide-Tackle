import { useCatches, useSpots } from '../lib/records';
import { KEYS, useStored } from '../lib/storage';
import { useCloud } from '../lib/cloud';
import { useFeed } from '../lib/feed';
import { compass, formatDate, formatTime } from '../lib/time';
import type { CatchEntry } from '../types';
import { placeName } from '../lib/place';
import { usePhotoUrl } from '../components/usePhotoUrl';

export default function CatchLogPage() {
  const catches = useCatches();
  const spots = useSpots();
  const sorted = [...catches].sort((a, b) => b.dateTime.localeCompare(a.dateTime));
  return (
    <>
      <header className="page-head">
        <h1>Catch log</h1>
        <a className="btn primary" href="#/log/new">+ Add catch</a>
      </header>
      {sorted.length > 0 && <BackupNudge />}
      {sorted.length === 0 && <p className="muted">No catches yet. Tight lines!</p>}
      <ul className="list">
        {sorted.map((c) => (
          <CatchCard key={c.id} c={c} where={placeName(c, spots)} />
        ))}
      </ul>
      <p className="footer-link">
        <a href="#/backup">Backup &amp; sync</a>
      </p>
    </>
  );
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

function CatchCard({ c, where }: { c: CatchEntry; where: string }) {
  const photo = usePhotoUrl(c.photoId);
  const shared = useFeed().mySharedCatchIds.includes(c.id);
  const k = c.conditions;
  return (
    <li className="card catch-card">
      <a className="card-link" href={`#/log/${c.id}/edit`}>
        <div className="catch-main">
          {photo ? <img className="thumb" src={photo} alt={c.species} /> : <div className="thumb placeholder" aria-hidden>🐟</div>}
          <div>
            <h2>
              {c.species}
              {shared && <span className="shared-pill">👪 Shared</span>}
            </h2>
            <div className="muted small">
              {formatDate(c.dateTime)} · {formatTime(c.dateTime)} · {c.place ? '📍 ' : ''}{where}
            </div>
            <div className="small">
              {[c.lengthCm != null && `${c.lengthCm} cm`, c.weightKg != null && `${c.weightKg} kg`, c.baitRig].filter(Boolean).join(' · ')}
            </div>
          </div>
        </div>
        {k ? (
          <div className="small muted cond-line">
            💨 {k.windKmh != null ? `${Math.round(k.windKmh)} km/h ${compass(k.windDirDeg)}` : '–'} · 🌡 {k.temperatureC != null ? `${Math.round(k.temperatureC)}°C` : '–'} · ⏲{' '}
            {k.pressureHpa != null ? `${Math.round(k.pressureHpa)} hPa` : '–'} · 🌧 {k.precipMm ?? '–'} mm
            {k.waveHeightM != null && ` · 🌊 ${k.waveHeightM.toFixed(1)} m`}
          </div>
        ) : (
          <div className="small muted cond-line">{c.conditionsNote ?? 'No conditions attached.'}</div>
        )}
        {c.notes && <p className="small">{c.notes}</p>}
      </a>
    </li>
  );
}
