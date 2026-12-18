import { useEffect, useState } from 'react';
import { useCloud } from '../lib/cloud';
import { identifyFish, type FishIdResult, type FishIdUsage } from '../lib/fishId';
import { getPhoto } from '../lib/photos';

const CONFIDENCE: Record<FishIdResult['confidence'], string> = { high: 'Confident', medium: 'Fairly sure', low: 'Not sure' };

/** "Identify fish" button and result, under the catch photo. */
export default function FishIdPanel({
  photo,
  photoId,
  where,
  dateTime,
  species,
  onUse,
}: {
  photo: Blob | null;
  photoId: string | null;
  where: string;
  dateTime: string;
  species: string;
  onUse: (species: string) => void;
}) {
  const cloud = useCloud();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [answer, setAnswer] = useState<{ result: FishIdResult; usage: FishIdUsage } | null>(null);

  // A different photo means a different answer.
  useEffect(() => {
    setAnswer(null);
    setError('');
  }, [photo, photoId]);

  if (cloud.status === 'off' || (!photo && !photoId)) return null;
  if (!cloud.userId) {
    return (
      <p className="muted small">
        🔍 <a href="#/backup">Sign in</a> to identify fish from photos.
      </p>
    );
  }

  const run = async () => {
    setBusy(true);
    setError('');
    try {
      const blob = photo ?? (photoId ? await getPhoto(photoId) : undefined);
      if (!blob) throw new Error('Could not find the photo.');
      setAnswer(await identifyFish(blob, where, dateTime));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const r = answer?.result;
  const left = answer ? Math.max(0, answer.usage.dailyLimit - answer.usage.usedToday) : null;

  return (
    <div className="fish-id">
      {!r && (
        <button type="button" className="btn block" onClick={() => void run()} disabled={busy}>
          {busy ? 'Looking at your photo…' : '🔍 Identify fish'}
        </button>
      )}
      {error && <p className="error small" role="alert">{error}</p>}
      {r && !r.is_catch && (
        <div className="fish-id-card">
          <strong>No fish found in this photo.</strong>
          {r.advice && <p className="small muted">{r.advice}</p>}
        </div>
      )}
      {r && r.is_catch && (
        <div className="fish-id-card" aria-live="polite">
          <div className="fish-id-head">
            <div>
              <div className="muted small">Looks like</div>
              <div className="fish-id-name">{r.species}</div>
              {r.scientific_name && <div className="small muted"><em>{r.scientific_name}</em></div>}
            </div>
            <span className={`conf conf-${r.confidence}`}>{CONFIDENCE[r.confidence]}</span>
          </div>
          {r.key_features.length > 0 && (
            <ul className="small fish-id-features">
              {r.key_features.map((f) => <li key={f}>{f}</li>)}
            </ul>
          )}
          {species === r.species ? (
            <p className="small">✓ Species set to {r.species}.</p>
          ) : (
            <button type="button" className="btn primary block" onClick={() => onUse(r.species)}>Use “{r.species}”</button>
          )}
          {r.alternatives.length > 0 && (
            <div className="fish-id-alts">
              <div className="small muted">Could also be:</div>
              {r.alternatives.map((a) => (
                <div key={a.species} className="fish-id-alt">
                  <div className="small">
                    <strong>{a.species}</strong>: {a.how_to_tell}
                  </div>
                  {species !== a.species && (
                    <button type="button" className="btn" onClick={() => onUse(a.species)}>Use</button>
                  )}
                </div>
              ))}
            </div>
          )}
          {r.advice && <p className="small muted">💡 {r.advice}</p>}
          <p className="small muted">
            AI can be wrong. Check before you keep a fish.{left != null && ` ${left} ID${left === 1 ? '' : 's'} left today.`}
          </p>
        </div>
      )}
    </div>
  );
}
