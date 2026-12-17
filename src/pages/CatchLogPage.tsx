import { useCatches, useSpots } from '../lib/storage';
import { compass, formatDate, formatTime } from '../lib/time';
import type { CatchEntry, Spot } from '../types';
import { usePhotoUrl } from '../components/usePhotoUrl';

export default function CatchLogPage() {
  const [catches] = useCatches();
  const [spots] = useSpots();
  const sorted = [...catches].sort((a, b) => b.dateTime.localeCompare(a.dateTime));
  return (
    <>
      <header className="page-head">
        <h1>Catch log</h1>
        <a className="btn primary" href="#/log/new">+ Add catch</a>
      </header>
      {sorted.length === 0 && <p className="muted">No catches yet. Tight lines!</p>}
      <ul className="list">
        {sorted.map((c) => (
          <CatchCard key={c.id} c={c} spot={spots.find((s) => s.id === c.spotId)} />
        ))}
      </ul>
    </>
  );
}

function CatchCard({ c, spot }: { c: CatchEntry; spot?: Spot }) {
  const photo = usePhotoUrl(c.photoId);
  const k = c.conditions;
  return (
    <li className="card catch-card">
      <a className="card-link" href={`#/log/${c.id}/edit`}>
        <div className="catch-main">
          {photo ? <img className="thumb" src={photo} alt={c.species} /> : <div className="thumb placeholder" aria-hidden>🐟</div>}
          <div>
            <h2>{c.species}</h2>
            <div className="muted small">
              {formatDate(c.dateTime)} · {formatTime(c.dateTime)} · {spot?.name ?? 'Deleted spot'}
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
