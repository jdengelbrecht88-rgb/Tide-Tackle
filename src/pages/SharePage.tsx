import { useEffect, useState, type FormEvent } from 'react';
import { BackLink, Field, SPOT_ICON } from '../components/ui';
import { usePhotoUrl } from '../components/usePhotoUrl';
import { useCloud } from '../lib/cloud';
import { deletePost, myPostFor, shareCatch, useFeed, type FeedPost } from '../lib/feed';
import { useCatches, useSpots } from '../lib/records';
import { placeOf } from '../lib/place';
import { go } from '../router';
import { formatDate } from '../lib/time';
import { NameCard } from './FamilyPage';

/** Share one of your catches to the family feed, or update/remove it. */
export default function SharePage({ catchId }: { catchId: string }) {
  const cloud = useCloud();
  const feed = useFeed();
  const c = useCatches().find((x) => x.id === catchId);
  const spots = useSpots();
  const spot = c ? placeOf(c, spots) ?? undefined : undefined;
  const photo = usePhotoUrl(c?.photoId ?? null);

  const [existing, setExisting] = useState<FeedPost | null | undefined>(undefined);
  const [includeSpot, setIncludeSpot] = useState(true);
  const [caption, setCaption] = useState('');
  const [includeBait, setIncludeBait] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    myPostFor(catchId)
      .catch(() => null)
      .then((p) => {
        if (cancelled) return;
        setExisting(p);
        setIncludeSpot(p ? !!p.spot : true);
        setCaption(p?.caption ?? '');
        setIncludeBait(p ? !!p.bait : true);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [catchId, cloud.userId]);

  const back = <BackLink href={`#/log/${encodeURIComponent(catchId)}/edit`}>Catch</BackLink>;

  if (!c) {
    return (
      <>
        <BackLink href="#/log">Catches</BackLink>
        <p className="muted">That catch isn’t on this phone.</p>
      </>
    );
  }
  if (!cloud.userId) {
    return (
      <>
        {back}
        <h1>Share to family</h1>
        <p className="small">Sign in first to share with the family.</p>
        <a className="btn primary block" href="#/backup">Sign in</a>
      </>
    );
  }

  const named = !!feed.names[cloud.userId];
  const hasBait = c.baitRig.trim().length > 0;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await shareCatch(c, spot, { includeSpot, caption, includeBait });
      go('/family');
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!existing || !confirm('Remove this post from the family feed? Comments and reactions on it go too. Your catch stays in your log.')) return;
    setBusy(true);
    setError('');
    try {
      await deletePost(existing);
      setExisting(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const size = [c.lengthCm != null && `${c.lengthCm} cm`, c.weightKg != null && `${c.weightKg} kg`, includeBait && hasBait && `on ${c.baitRig.trim()}`]
    .filter(Boolean)
    .join(' · ');

  return (
    <>
      {back}
      <h1>{existing ? 'Your family post' : 'Share to family'}</h1>

      {!named && (
        <section className="card">
          <h2>First, your name</h2>
          <NameCard compact />
        </section>
      )}

      <section className="card share-preview" aria-label="Preview">
        {photo && <img className="post-photo" src={photo} alt={c.species} />}
        <h2 className="post-species">{c.species}</h2>
        <div className="small muted">
          {formatDate(c.dateTime)}
          {spot && includeSpot && ` · ${spot.type ? SPOT_ICON[spot.type] : '📍'} ${spot.name}`}
        </div>
        {size && <div className="small">{size}</div>}
        {caption.trim() && <p className="post-caption">{caption.trim()}</p>}
      </section>

      <form className="form" onSubmit={submit}>
        <Field label="Caption">
          <textarea rows={3} value={caption} onChange={(e) => setCaption(e.target.value)} maxLength={1000} placeholder="How did it go?" />
        </Field>
        {spot && (
          <label className="check">
            <input type="checkbox" checked={includeSpot} onChange={(e) => setIncludeSpot(e.target.checked)} />
            <span>Show the spot ({spot.name}) so family can find it on a map</span>
          </label>
        )}
        {hasBait && (
          <label className="check">
            <input type="checkbox" checked={includeBait} onChange={(e) => setIncludeBait(e.target.checked)} />
            <span>Show bait / rig ({c.baitRig.trim()})</span>
          </label>
        )}
        <p className="muted small">
          Shared with the family: {c.photoId ? 'photo, ' : ''}species, size{hasBait && includeBait ? ', bait' : ''}, the day{spot && includeSpot ? ' and the spot’s location' : ''}. Not shared: the time, weather or your notes.
        </p>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="btn primary block" disabled={busy || !named || existing === undefined}>
          {busy ? 'Sharing…' : existing ? 'Update post' : 'Share to family'}
        </button>
        {existing && (
          <button type="button" className="btn danger block" onClick={remove} disabled={busy}>Remove from family feed</button>
        )}
      </form>
    </>
  );
}
