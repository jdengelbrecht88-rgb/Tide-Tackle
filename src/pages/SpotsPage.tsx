import { useMemo } from 'react';
import { useSpots } from '../lib/records';
import { ScoreBadge } from '../components/ui';
import { SpotIcon } from '../components/Icon';
import { mapsUrl } from '../lib/place';
import SpotsMap from '../components/SpotsMap';
import { hashParams } from '../router';
import { WeekCard, dayName, useWeekPlan, type WeekData } from './WeekPage';
import { scoreAll } from '../lib/biteScore';
import { windowLabel } from '../lib/week';
import { compass, nowMelbourne } from '../lib/time';
import type { Spot } from '../types';

interface SpotGlance {
  nowScore: number | null;
  windKmh: number | null;
  windDir: string;
  next: { label: string; score: number } | null;
  danger: string | null;
}

/** At-a-glance line for each spot: score now, wind now, next good window, any danger today. */
function useGlances(week: WeekData): Map<string, SpotGlance> {
  return useMemo(() => {
    const out = new Map<string, SpotGlance>();
    const hourNow = nowMelbourne().slice(0, 13) + ':00';
    for (const [id, f] of week.forecasts) {
      const i = f.hours.findIndex((h) => h.time === hourNow);
      const score = i >= 0 ? scoreAll(f.hours, f.days, undefined, f.tides)[i].score : null;
      const days = week.plan?.days ?? [];
      let next: SpotGlance['next'] = null;
      for (const d of days) {
        const sd = d.spots.find((x) => x.spot.id === id);
        if (sd?.window) {
          next = { label: `${dayName(d.date)} ${windowLabel(sd.window)}`, score: sd.window.avg };
          break;
        }
      }
      const today = days[0]?.spots.find((x) => x.spot.id === id);
      out.set(id, {
        nowScore: score,
        windKmh: i >= 0 ? f.hours[i].windKmh : null,
        windDir: i >= 0 ? compass(f.hours[i].windDirDeg) : '',
        next,
        danger: today?.warnings.find((w) => w.level === 'unsafe')?.text ?? null,
      });
    }
    return out;
  }, [week.forecasts, week.plan]);
}

export default function SpotsPage() {
  const spots = useSpots();
  const week = useWeekPlan();
  const glances = useGlances(week);
  const view = hashParams().get('view') === 'map' ? 'map' : 'list';
  return (
    <>
      <header className="page-head">
        <h1>Tide &amp; Tackle</h1>
        <a className="btn primary" href="#/spots/new">+ Add spot</a>
      </header>
      <nav className="seg seg-2" aria-label="Spots view">
        <a href="#/spots" className={view === 'list' ? 'on' : ''} aria-current={view === 'list' ? 'page' : undefined}>List</a>
        <a href="#/spots?view=map" className={view === 'map' ? 'on' : ''} aria-current={view === 'map' ? 'page' : undefined}>Map</a>
      </nav>

      {view === 'map' ? (
        <SpotsMap spots={spots} />
      ) : (
        <>
          {spots.length === 0 && <p className="muted">No spots yet. Add your first one.</p>}
          <WeekCard week={week} />
          <ul className="list">
            {spots.map((s) => (
              <SpotCard key={s.id} s={s} g={glances.get(s.id)} />
            ))}
          </ul>
          <p className="footer-link">
            <a href="#/backup">Backup, sync or share your spots</a>
          </p>
        </>
      )}
    </>
  );
}

function SpotCard({ s, g }: { s: Spot; g: SpotGlance | undefined }) {
  return (
    <li className="card spot-card">
      <a className="card-link" href={`#/spots/${s.id}`}>
        <div className="spot-title">
          <SpotIcon type={s.type} />
          <div className="spot-title-text">
            <h2>{s.name}</h2>
            <div className="muted small">
              {s.type[0].toUpperCase() + s.type.slice(1)}
              {g?.windKmh != null && ` · 💨 ${Math.round(g.windKmh)} km/h ${g.windDir} now`}
            </div>
          </div>
          {g?.nowScore != null && (
            <span className="spot-now" title="Bite score right now">
              <ScoreBadge score={g.nowScore} />
            </span>
          )}
        </div>
        {g?.next ? (
          <div className="spot-next small">
            Next best: <strong>{g.next.label}</strong> <span className="muted">({g.next.score})</span>
          </div>
        ) : !g ? (
          <div className="spot-next small muted">Tap for conditions and bite times</div>
        ) : null}
        {g?.danger && <div className="warn warn-unsafe small">⛔ Today: {g.danger}</div>}
        {s.targetSpecies.length > 0 && (
          <div className="chips">
            {s.targetSpecies.map((t) => (
              <span key={t} className="chip">{t}</span>
            ))}
          </div>
        )}
      </a>
      <div className="spot-actions">
        <a className="btn small-btn" href={mapsUrl(s)} target="_blank" rel="noreferrer">🗺️ Open in Maps</a>
      </div>
    </li>
  );
}
