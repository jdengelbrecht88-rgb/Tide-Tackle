import { useEffect, useState, type FormEvent } from 'react';
import { useCloud } from '../lib/cloud';
import {
  REACTIONS, addComment, deleteComment, deletePost, loadOlder, markFeedSeen, nameOf, refreshFeed, setMyName,
  toggleReaction, useFeed, useFeedPhoto, type FeedComment, type FeedPost,
} from '../lib/feed';
import { saveSpot, uid, useCatches, useSpots } from '../lib/records';
import { isIOS } from '../lib/cloud';
import { SpotIcon } from '../components/Icon';
import type { Spot } from '../types';
import { formatDate } from '../lib/time';
import { disablePush, enablePush, sendTestPush, usePushRefresh, usePushStatus } from '../lib/push';

function ago(iso: string): string {
  const s = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 1000));
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  if (s < 7 * 86400) return `${Math.round(s / 86400)} d ago`;
  return new Date(iso).toLocaleDateString('en-AU', { day: 'numeric', month: 'short' });
}

const initial = (name: string) => name.trim().charAt(0).toUpperCase() || '?';

export default function FamilyPage() {
  const cloud = useCloud();
  const feed = useFeed();

  useEffect(() => {
    if (cloud.userId && Date.now() - (feed.loadedAt ?? 0) > 15_000) void refreshFeed();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cloud.userId]);
  useEffect(() => {
    if (document.visibilityState === 'visible') markFeedSeen();
  }, [feed.posts]);

  if (cloud.status === 'off') {
    return (
      <>
        <h1>Family</h1>
        <p className="muted">The family feed needs cloud sync, which isn’t set up in this copy of the app.</p>
      </>
    );
  }

  if (!cloud.userId) {
    return (
      <>
        <h1>Family</h1>
        <section className="card">
          <h2>See what the family is catching</h2>
          <ul className="perks small">
            <li>📸 Photos and sizes of everyone's catches</li>
            <li>📍 Share a spot so others can fish it too</li>
            <li>🔔 Get a notification when someone posts</li>
            <li>💬 Comment and react</li>
          </ul>
          <a className="btn primary block" href="#/backup">{cloud.status === 'starting' ? 'Connecting…' : 'Sign in'}</a>
          <p className="muted small">Invite only: just the family can see it.</p>
        </section>
        <div className="feed-preview" aria-hidden>
          <span className="preview-tag">Example</span>
          <div className="card post">
            <div className="post-head">
              <span className="avatar">J</span>
              <div>
                <strong>Josie</strong>
                <div className="muted small">2 h ago · Rye Pier</div>
              </div>
            </div>
            <div className="preview-photo">🐟</div>
            <div><strong>King George Whiting</strong> · 38 cm</div>
            <div className="muted small">Rising tide · light northerly · pipis</div>
            <div className="chips">
              <span className="chip">👍 3</span>
              <span className="chip">🎣 2</span>
              <span className="chip">💬 1</span>
            </div>
          </div>
        </div>
      </>
    );
  }

  const myName = feed.names[cloud.userId];

  return (
    <>
      <header className="page-head">
        <h1>Family</h1>
        <button className="btn" onClick={() => void refreshFeed()} disabled={feed.loading}>
          {feed.loading ? 'Loading…' : 'Refresh'}
        </button>
      </header>

      {!myName && <NameCard />}
      <NotifyCard />
      {feed.error && <p className="error small" role="alert">{feed.error}</p>}

      {feed.posts.length === 0 && !feed.loading && (
        <section className="card">
          <h2>Nothing shared yet</h2>
          <p className="small">
            Be the first: open a catch in <a href="#/log">Catches</a> and tap <strong>Share to family</strong>.
          </p>
        </section>
      )}

      <ul className="list">
        {feed.posts.map((p) => (
          <PostCard key={p.id} post={p} me={cloud.userId!} canComment={!!myName} isAdmin={feed.isAdmin} />
        ))}
      </ul>

      {feed.hasMore && (
        <button className="btn block" style={{ marginTop: '0.75rem' }} onClick={() => void loadOlder()} disabled={feed.loading}>
          Show older posts
        </button>
      )}
      {feed.isAdmin && (
        <p className="footer-link small">
          <a href="#/family/admin">🔍 Fish ID admin: spending and limits</a>
        </p>
      )}
      {feed.posts.length > 0 && (
        <p className="footer-link small muted">
          Share a catch from <a href="#/log">Catches</a>. Only the family can see this.
        </p>
      )}
    </>
  );
}

const NOTIFY_DISMISSED = 'tt.push.dismissed';

/** Turn post notifications on or off for this phone. */
function NotifyCard() {
  const status = usePushStatus();
  usePushRefresh();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [dismissed, setDismissed] = useState(() => localStorage.getItem(NOTIFY_DISMISSED) === '1');
  const run = (fn: () => Promise<void>, ok?: string) => async () => {
    setBusy(true);
    setMsg('');
    try {
      await fn();
      if (ok) setMsg(ok);
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  if (status === 'unsupported' || status === 'dev') return null;
  if (status === 'on') {
    return (
      <div className="notify-row small">
        <span>🔔 Notifications on for this phone</span>
        <span className="notify-actions">
          <button className="link-btn" onClick={run(sendTestPush, 'Test sent. It should pop up in a few seconds.')} disabled={busy}>Send a test</button>
          <button className="link-btn" onClick={run(disablePush)} disabled={busy}>Turn off</button>
        </span>
        {msg && <span className="muted notify-msg" role="status">{msg}</span>}
      </div>
    );
  }
  if (dismissed) {
    return (
      <div className="notify-row small">
        <span className="muted">🔕 Notifications off</span>
        <button className="link-btn" onClick={() => { localStorage.removeItem(NOTIFY_DISMISSED); setDismissed(false); }}>Turn on</button>
      </div>
    );
  }
  return (
    <section className="card notify-card">
      <h2>🔔 Know when someone catches something</h2>
      {status === 'needs-install' ? (
        <p className="small">
          On iPhone, notifications only work from the Home Screen app. In Safari tap <strong>Share</strong> → <strong>Add to Home Screen</strong>,
          then open Tide &amp; Tackle from there and come back here.
        </p>
      ) : status === 'denied' ? (
        <p className="small">
          Notifications are blocked for this app. Turn them on in{' '}
          {isIOS() ? 'Settings → Notifications → Tide & Tackle' : 'the app’s settings (long-press the icon → App info → Notifications)'}, then come back here.
        </p>
      ) : (
        <>
          <p className="small">Get a notification on this phone whenever someone in the family shares a catch.</p>
          <div className="toolbar">
            <button className="btn primary" onClick={run(enablePush, 'Done! You’ll get a notification for new posts.')} disabled={busy}>
              {busy ? 'Turning on…' : 'Turn on notifications'}
            </button>
            <button className="btn" onClick={() => { localStorage.setItem(NOTIFY_DISMISSED, '1'); setDismissed(true); }}>Not now</button>
          </div>
        </>
      )}
      {msg && <p className="small" role="status">{msg}</p>}
    </section>
  );
}

export function NameCard({ compact }: { compact?: boolean }) {
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const save = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await setMyName(name);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <form className={compact ? 'form' : 'card form'} onSubmit={save}>
      {!compact && <h2>What should the family call you?</h2>}
      <label className="field">
        <span className="field-label">Your name</span>
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} autoComplete="given-name" placeholder="e.g. Sam" />
        <span className="field-hint">Shown on your posts and comments.</span>
      </label>
      <button className="btn primary" disabled={busy || !name.trim()}>{busy ? 'Saving…' : 'Save name'}</button>
      {error && <p className="error small" role="alert">{error}</p>}
    </form>
  );
}

function PostCard({ post, me, canComment, isAdmin }: { post: FeedPost; me: string; canComment: boolean; isAdmin: boolean }) {
  const photo = useFeedPhoto(post.photoPath);
  const catches = useCatches();
  const [error, setError] = useState('');
  const [showAll, setShowAll] = useState(false);
  const mine = post.userId === me;
  const name = mine ? 'You' : nameOf(post.userId);
  const canEdit = mine && catches.some((c) => c.id === post.catchId);
  const run = (fn: () => Promise<void>) => {
    setError('');
    fn().catch((e) => setError(e instanceof Error ? e.message : String(e)));
  };

  const remove = () => {
    const msg = mine ? 'Remove this post from the family feed? Your catch stays in your log.' : `Remove ${nameOf(post.userId)}’s post for everyone?`;
    if (confirm(msg)) run(() => deletePost(post));
  };

  const size = [post.lengthCm != null && `${post.lengthCm} cm`, post.weightKg != null && `${post.weightKg} kg`, post.bait && `on ${post.bait}`]
    .filter(Boolean)
    .join(' · ');
  const comments = showAll ? post.comments : post.comments.slice(-3);

  return (
    <li className="card post">
      <div className="post-head">
        <span className="avatar" aria-hidden>{initial(mine ? nameOf(me) : name)}</span>
        <div className="post-who">
          <strong>{name}</strong>
          <span className="muted small">
            {formatDate(post.caughtOn)}
            {post.spot ? ` · ${post.spot.name}` : post.area && ` · ${post.area}`}
          </span>
        </div>
        <span className="muted small post-ago">{ago(post.createdAt)}</span>
      </div>

      {post.photoPath &&
        (photo ? <img className="post-photo" src={photo} alt={post.species} /> : <div className="post-photo placeholder" aria-label="Photo loading" />)}

      <h2 className="post-species">{post.species}</h2>
      {size && <div className="small">{size}</div>}
      {post.caption && <p className="post-caption">{post.caption}</p>}
      {post.spot && <SpotRow spot={post.spot} species={post.species} by={mine ? null : nameOf(post.userId)} />}

      <div className="reactions" role="group" aria-label="Reactions">
        {REACTIONS.map((emoji) => {
          const who = post.reactions.filter((r) => r.emoji === emoji);
          const on = who.some((r) => r.userId === me);
          return (
            <button
              key={emoji}
              type="button"
              className={`reaction${on ? ' on' : ''}`}
              aria-pressed={on}
              title={who.map((r) => (r.userId === me ? 'You' : nameOf(r.userId))).join(', ')}
              onClick={() => run(() => toggleReaction(post.id, emoji))}
            >
              <span aria-hidden>{emoji}</span>
              {who.length > 0 && <span className="reaction-count">{who.length}</span>}
            </button>
          );
        })}
      </div>

      {post.comments.length > 3 && !showAll && (
        <button type="button" className="link-btn small" onClick={() => setShowAll(true)}>
          Show all {post.comments.length} comments
        </button>
      )}
      {comments.length > 0 && (
        <ul className="comments">
          {comments.map((c) => (
            <CommentRow key={c.id} c={c} me={me} canDelete={c.userId === me || isAdmin} onDelete={() => run(() => deleteComment(c))} />
          ))}
        </ul>
      )}

      {canComment ? <CommentBox postId={post.id} onError={setError} /> : <p className="muted small">Add your name at the top to comment.</p>}

      {error && <p className="error small" role="alert">{error}</p>}

      {(canEdit || mine || isAdmin) && (
        <div className="post-actions">
          {canEdit && <a href={`#/family/share/${encodeURIComponent(post.catchId)}`}>Edit post</a>}
          {(mine || isAdmin) && (
            <button type="button" className="link-btn danger-text" onClick={remove}>Remove post</button>
          )}
        </div>
      )}
    </li>
  );
}

function CommentRow({ c, me, canDelete, onDelete }: { c: FeedComment; me: string; canDelete: boolean; onDelete: () => void }) {
  return (
    <li className="comment">
      <div>
        <strong>{c.userId === me ? 'You' : nameOf(c.userId)}</strong> {c.body}
        <span className="muted small"> · {ago(c.createdAt)}</span>
      </div>
      {canDelete && (
        <button type="button" className="comment-delete" aria-label="Delete comment" onClick={() => confirm('Delete this comment?') && onDelete()}>
          ×
        </button>
      )}
    </li>
  );
}

function CommentBox({ postId, onError }: { postId: string; onError: (m: string) => void }) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const send = async (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    setBusy(true);
    onError('');
    try {
      await addComment(postId, text);
      setText('');
    } catch (err) {
      onError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <form className="comment-box" onSubmit={send}>
      <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Add a comment…" maxLength={1000} aria-label="Comment" enterKeyHint="send" />
      <button className="btn" disabled={busy || !text.trim()}>{busy ? '…' : 'Send'}</button>
    </form>
  );
}

/** Within about 100 m counts as the same spot. */
function nearby(a: { lat: number; lon: number }, b: { lat: number; lon: number }): boolean {
  const dLat = (a.lat - b.lat) * 111_000;
  const dLon = (a.lon - b.lon) * 111_000 * Math.cos((a.lat * Math.PI) / 180);
  return Math.hypot(dLat, dLon) < 100;
}

function mapsUrl(s: { name: string; lat: number; lon: number }): string {
  return isIOS()
    ? `https://maps.apple.com/?ll=${s.lat},${s.lon}&q=${encodeURIComponent(s.name)}`
    : `https://www.google.com/maps/search/?api=1&query=${s.lat},${s.lon}`;
}

function SpotRow({ spot, species, by }: { spot: NonNullable<FeedPost['spot']>; species: string; by: string | null }) {
  const spots = useSpots();
  const mineAlready = spots.find((s) => nearby(s, spot));
  const [saving, setSaving] = useState(false);
  const save = async () => {
    setSaving(true);
    const s: Spot = {
      id: uid(),
      name: spot.name,
      lat: spot.lat,
      lon: spot.lon,
      type: spot.type ?? 'pier',
      targetSpecies: [species],
      notes: by ? `Shared by ${by}.` : '',
    };
    await saveSpot(s).finally(() => setSaving(false));
  };
  return (
    <div className="post-spot">
      <div className="post-spot-name">
        <SpotIcon type={spot.type} size="sm" /> <strong>{spot.name}</strong>
        <span className="muted small"> {spot.lat.toFixed(4)}, {spot.lon.toFixed(4)}</span>
      </div>
      <div className="post-spot-actions">
        <a className="btn" href={mapsUrl(spot)} target="_blank" rel="noreferrer">🗺️ Open in Maps</a>
        {mineAlready ? (
          <a className="btn" href={`#/spots/${mineAlready.id}`}>✓ In your spots</a>
        ) : (
          <button type="button" className="btn" onClick={() => void save()} disabled={saving}>
            {saving ? 'Saving…' : '＋ Save to my spots'}
          </button>
        )}
      </div>
    </div>
  );
}
