import { useSpots } from '../lib/records';
import { SPOT_ICON } from '../components/ui';
import SpotsMap from '../components/SpotsMap';
import { hashParams } from '../router';

export default function SpotsPage() {
  const spots = useSpots();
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
          <ul className="list">
            {spots.map((s) => (
              <li key={s.id} className="card spot-card">
                <a className="card-link" href={`#/spots/${s.id}`}>
                  <div className="spot-title">
                    <span className="spot-icon" aria-hidden>{SPOT_ICON[s.type]}</span>
                    <div>
                      <h2>{s.name}</h2>
                      <div className="muted small">
                        {s.type[0].toUpperCase() + s.type.slice(1)} · {s.lat.toFixed(4)}, {s.lon.toFixed(4)}
                      </div>
                    </div>
                  </div>
                  {s.targetSpecies.length > 0 && (
                    <div className="chips">
                      {s.targetSpecies.map((t) => (
                        <span key={t} className="chip">{t}</span>
                      ))}
                    </div>
                  )}
                  <div className="card-cta">See conditions &amp; bite times →</div>
                </a>
                <div className="row-actions">
                  <a className="btn" href={`#/spots/${s.id}/edit`}>Edit</a>
                </div>
              </li>
            ))}
          </ul>
          <p className="footer-link">
            <a href="#/backup">Backup, restore or share your spots</a>
          </p>
        </>
      )}
    </>
  );
}
