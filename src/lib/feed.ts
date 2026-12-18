/**
 * The family feed: catches people chose to share, with comments and reactions.
 *
 * Unlike your own spots and catches (which live on the phone and sync), the
 * feed lives in the cloud. The last loaded copy is kept on the phone so the
 * feed still shows offline; posting, commenting and reacting need signal.
 *
 * What a post shares: the photo, species, size, bait (optional), the day it
 * was caught, the spot (name and position, unless you untick it; a rough area
 * is kept either way) and a caption. Never the time of day, conditions or
 * your private notes.
 */
import { useEffect, useState, useSyncExternalStore } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { friendly, getClient, getCloud, subscribeCloud } from './cloud';
import { getPhoto } from './photos';
import type { CatchEntry, CatchPlace, Spot, SpotType } from '../types';
import { roughArea } from '../config/regions';
import { announcePost, refreshPush } from './push';
import { allRecords } from './records';
import { placeOf } from './place';

export const REACTIONS = ['🎣', '👏', '😮', '😂'] as const;
export type Reaction = (typeof REACTIONS)[number];

export interface FeedComment {
  id: string;
  postId: string;
  userId: string;
  body: string;
  createdAt: string;
}

export interface FeedPost {
  id: string;
  userId: string;
  catchId: string;
  species: string;
  lengthCm: number | null;
  weightKg: number | null;
  bait: string | null;
  area: string | null;
  /** The exact spot, if the poster included it. */
  spot: { name: string; lat: number; lon: number; type: SpotType | null } | null;
  caption: string | null;
  caughtOn: string; // YYYY-MM-DD
  photoPath: string | null;
  createdAt: string;
  updatedAt: string;
  comments: FeedComment[];
  reactions: Array<{ userId: string; emoji: Reaction }>;
}

export interface FeedState {
  userId: string | null;
  posts: FeedPost[];
  names: Record<string, string>;
  /** Catches of yours that are in the feed (by catch id). */
  mySharedCatchIds: string[];
  isAdmin: boolean;
  loadedAt: number | null;
  loading: boolean;
  error: string | null;
  hasMore: boolean;
  /** Something new from someone else since you last looked. */
  unseen: boolean;
}

const PAGE = 30;
const empty: FeedState = {
  userId: null, posts: [], names: {}, mySharedCatchIds: [], isAdmin: false,
  loadedAt: null, loading: false, error: null, hasMore: false, unseen: false,
};
let state: FeedState = empty;
const listeners = new Set<() => void>();
function set(patch: Partial<FeedState>) {
  state = { ...state, ...patch };
  if (patch.posts || patch.userId !== undefined) state.unseen = computeUnseen();
  listeners.forEach((l) => l());
  if (patch.posts || patch.names || patch.mySharedCatchIds || patch.isAdmin !== undefined) saveCache();
}

export function useFeed(): FeedState {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => void listeners.delete(l);
    },
    () => state,
  );
}
export const getFeed = () => state;

/* ---------- Offline copy and "new since you looked" ---------- */

const cacheKey = (uid: string) => `tt.feed.v1.${uid}`;
const seenKey = (uid: string) => `tt.feedSeen.${uid}`;

function saveCache() {
  if (!state.userId) return;
  try {
    const { posts, names, mySharedCatchIds, isAdmin, loadedAt } = state;
    localStorage.setItem(cacheKey(state.userId), JSON.stringify({ posts, names, mySharedCatchIds, isAdmin, loadedAt }));
  } catch {
    /* storage full: the feed still works online */
  }
}

function loadCache(uid: string): Partial<FeedState> {
  try {
    return JSON.parse(localStorage.getItem(cacheKey(uid)) ?? '{}') as Partial<FeedState>;
  } catch {
    return {};
  }
}

function newestByOthers(): string {
  let newest = '';
  for (const p of state.posts) {
    if (p.userId !== state.userId && p.createdAt > newest) newest = p.createdAt;
    for (const c of p.comments) if (c.userId !== state.userId && c.createdAt > newest) newest = c.createdAt;
  }
  return newest;
}

function computeUnseen(): boolean {
  if (!state.userId) return false;
  // Only judge once the feed has loaded at least once for this person.
  if (state.loadedAt == null) return false;
  const newest = newestByOthers();
  const seen = localStorage.getItem(seenKey(state.userId));
  // First look: don't light up for everything already there. An empty feed
  // records "" so the very first post anyone shares still lights up.
  if (seen == null) {
    localStorage.setItem(seenKey(state.userId), newest);
    return false;
  }
  return newest > seen;
}

/** Call while the feed is on screen. */
export function markFeedSeen() {
  if (!state.userId) return;
  const newest = newestByOthers();
  if (newest) localStorage.setItem(seenKey(state.userId), newest);
  if (state.unseen) set({ unseen: false });
}

/* ---------- Loading ---------- */

interface PostRow {
  id: string; user_id: string; catch_id: string; species: string;
  length_cm: number | null; weight_kg: number | null; bait: string | null; area: string | null;
  caption: string | null; caught_on: string; photo_path: string | null; created_at: string; updated_at: string;
  spot_name: string | null; spot_lat: number | null; spot_lon: number | null; spot_type: SpotType | null;
}

const spotOf = (p: PostRow): FeedPost['spot'] =>
  p.spot_lat != null && p.spot_lon != null ? { name: p.spot_name || 'Spot', lat: p.spot_lat, lon: p.spot_lon, type: p.spot_type } : null;
interface CommentRow { id: string; post_id: string; user_id: string; body: string; created_at: string }
interface ReactionRow { post_id: string; user_id: string; emoji: Reaction }

const toComment = (r: CommentRow): FeedComment => ({ id: r.id, postId: r.post_id, userId: r.user_id, body: r.body, createdAt: r.created_at });

async function fetchPage(client: SupabaseClient, before?: string): Promise<FeedPost[]> {
  let q = client.from('posts').select('*').order('created_at', { ascending: false }).limit(PAGE);
  if (before) q = q.lt('created_at', before);
  const { data, error } = await q;
  if (error) throw error;
  const rows = data as PostRow[];
  if (rows.length === 0) return [];
  const ids = rows.map((r) => r.id);
  const [c, r] = await Promise.all([
    client.from('comments').select('*').in('post_id', ids).order('created_at'),
    client.from('reactions').select('post_id,user_id,emoji').in('post_id', ids),
  ]);
  if (c.error) throw c.error;
  if (r.error) throw r.error;
  const comments = c.data as CommentRow[];
  const reactions = r.data as ReactionRow[];
  return rows.map((p) => ({
    id: p.id, userId: p.user_id, catchId: p.catch_id, species: p.species,
    lengthCm: p.length_cm == null ? null : Number(p.length_cm),
    weightKg: p.weight_kg == null ? null : Number(p.weight_kg),
    bait: p.bait, area: p.area, spot: spotOf(p), caption: p.caption, caughtOn: p.caught_on, photoPath: p.photo_path,
    createdAt: p.created_at, updatedAt: p.updated_at,
    comments: comments.filter((x) => x.post_id === p.id).map(toComment),
    reactions: reactions.filter((x) => x.post_id === p.id).map((x) => ({ userId: x.user_id, emoji: x.emoji })),
  }));
}

let inflight: Promise<void> | null = null;

/** Load the newest posts, everyone's names, and which of your catches are shared. */
export function refreshFeed(): Promise<void> {
  const uid = getCloud().userId;
  if (!uid) return Promise.resolve();
  inflight ??= (async () => {
    set({ loading: true, error: null });
    try {
      const client = await getClient();
      const [posts, names, mine, admin] = await Promise.all([
        fetchPage(client),
        client.from('profiles').select('user_id,display_name'),
        client.from('posts').select('catch_id').eq('user_id', uid),
        client.rpc('is_admin'),
      ]);
      if (names.error) throw names.error;
      if (mine.error) throw mine.error;
      if (getCloud().userId !== uid) return; // signed out meanwhile
      set({
        posts,
        names: Object.fromEntries((names.data as Array<{ user_id: string; display_name: string }>).map((n) => [n.user_id, n.display_name])),
        mySharedCatchIds: (mine.data as Array<{ catch_id: string }>).map((m) => m.catch_id),
        isAdmin: admin.data === true,
        hasMore: posts.length === PAGE,
        loadedAt: Date.now(),
        loading: false,
      });
      void pruneFeedPhotos();
    } catch (e) {
      set({ loading: false, error: friendly(e) });
    } finally {
      inflight = null;
    }
  })();
  return inflight;
}

export async function loadOlder(): Promise<void> {
  const last = state.posts[state.posts.length - 1];
  if (!last || state.loading) return;
  set({ loading: true, error: null });
  try {
    const older = await fetchPage(await getClient(), last.createdAt);
    set({ posts: [...state.posts, ...older], hasMore: older.length === PAGE, loading: false });
  } catch (e) {
    set({ loading: false, error: friendly(e) });
  }
}

/** Wire the feed to sign-in: load the offline copy, then fetch. Call once at startup. */
export function startFeed() {
  const onCloud = () => {
    const uid = getCloud().userId;
    if (uid === state.userId) return;
    if (!uid) return set({ ...empty });
    set({ ...empty, ...loadCache(uid), userId: uid, loading: false, error: null });
    void refreshFeed().then(flushPendingUpdates);
    void refreshPush();
  };
  subscribeCloud(onCloud);
  onCloud();
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && state.userId && Date.now() - (state.loadedAt ?? 0) > 60_000) void refreshFeed();
  });
  window.addEventListener('online', () => state.userId && void refreshFeed().then(flushPendingUpdates));
  // A notification arrived while the app is open: show the new post straight away.
  navigator.serviceWorker?.addEventListener('message', (e) => {
    if (e.data === 'tt-feed-changed' && state.userId) void refreshFeed();
  });
}

/* ---------- Your name ---------- */

export const nameOf = (userId: string) => state.names[userId] || 'Family member';

export async function setMyName(name: string): Promise<void> {
  const uid = need();
  const display = name.trim().slice(0, 40);
  if (!display) throw new Error('Enter a name.');
  const { error } = await (await getClient()).from('profiles').upsert({ user_id: uid, display_name: display, updated_at: new Date().toISOString() });
  if (error) throw new Error(friendly(error));
  set({ names: { ...state.names, [uid]: display } });
}

function need(): string {
  const uid = getCloud().userId;
  if (!uid) throw new Error('Sign in first (Catches → Backup & sync).');
  if (!navigator.onLine) throw new Error('No signal right now. Try again when you’re back online.');
  return uid;
}

/* ---------- Sharing a catch ---------- */

export interface ShareOptions {
  /** Include the spot's name and position. */
  includeSpot: boolean;
  caption: string;
  includeBait: boolean;
  /** Keep the photo already in the post (the catch's photo hasn't changed). */
  keepPhoto?: boolean;
}

/** What you last chose when sharing each catch, so edits keep the same choices. */
const optsKey = (catchId: string) => `tt.shareOpts.${catchId}`;
function savedOptions(catchId: string): Omit<ShareOptions, 'caption' | 'keepPhoto'> | null {
  try {
    return JSON.parse(localStorage.getItem(optsKey(catchId)) ?? 'null');
  } catch {
    return null;
  }
}

/** Fetch your existing post for a catch, if any (it may be older than the loaded page). */
export async function myPostFor(catchId: string): Promise<FeedPost | null> {
  const uid = getCloud().userId;
  if (!uid) return null;
  const loaded = state.posts.find((p) => p.userId === uid && p.catchId === catchId);
  if (loaded) return loaded;
  if (!state.mySharedCatchIds.includes(catchId) || !navigator.onLine) return null;
  const { data } = await (await getClient()).from('posts').select('*').eq('user_id', uid).eq('catch_id', catchId).maybeSingle();
  if (!data) return null;
  const r = data as PostRow;
  return {
    id: r.id, userId: r.user_id, catchId: r.catch_id, species: r.species, lengthCm: r.length_cm, weightKg: r.weight_kg,
    bait: r.bait, area: r.area, spot: spotOf(r), caption: r.caption, caughtOn: r.caught_on, photoPath: r.photo_path,
    createdAt: r.created_at, updatedAt: r.updated_at, comments: [], reactions: [],
  };
}

/** Share a catch to the feed, or update it if it's already there. */
export async function shareCatch(c: CatchEntry, spot: CatchPlace | undefined, opts: ShareOptions): Promise<void> {
  const uid = need();
  const client = await getClient();
  const existing = await myPostFor(c.id);

  // A new file name each time, so phones never show a stale cached photo.
  let photoPath: string | null = null;
  const reuse = opts.keepPhoto && !!c.photoId && !!existing?.photoPath;
  const blob = c.photoId && !reuse ? await getPhoto(c.photoId) : undefined;
  if (reuse) photoPath = existing!.photoPath;
  else if (blob) {
    photoPath = `${uid}/${c.id}-${Date.now().toString(36)}.jpg`;
    const up = await client.storage.from('feed').upload(photoPath, blob, { contentType: 'image/jpeg', upsert: true });
    if (up.error) throw new Error(friendly(up.error));
    await putFeedPhoto(photoPath, blob);
  }

  const row = {
    user_id: uid,
    catch_id: c.id,
    species: c.species.slice(0, 80),
    length_cm: c.lengthCm,
    weight_kg: c.weightKg,
    bait: opts.includeBait && c.baitRig.trim() ? c.baitRig.trim().slice(0, 120) : null,
    area: spot ? roughArea(spot.lat, spot.lon) || null : null,
    spot_name: opts.includeSpot && spot ? spot.name.slice(0, 120) : null,
    spot_lat: opts.includeSpot && spot ? spot.lat : null,
    spot_lon: opts.includeSpot && spot ? spot.lon : null,
    spot_type: opts.includeSpot && spot ? spot.type : null,
    caption: opts.caption.trim().slice(0, 1000) || null,
    caught_on: c.dateTime.slice(0, 10),
    photo_path: photoPath,
    updated_at: new Date().toISOString(),
  };
  const { data: saved, error } = await client.from('posts').upsert(row, { onConflict: 'user_id,catch_id' }).select('id').single();
  if (error) {
    if (photoPath && !reuse) void client.storage.from('feed').remove([photoPath]);
    throw new Error(friendly(error));
  }
  if (existing?.photoPath && existing.photoPath !== photoPath) void client.storage.from('feed').remove([existing.photoPath]);
  try {
    localStorage.setItem(optsKey(c.id), JSON.stringify({ includeSpot: opts.includeSpot, includeBait: opts.includeBait }));
  } catch {
    /* fine */
  }
  if (!existing && saved) void announcePost((saved as { id: string }).id);
  await refreshFeed();
}

/* ---------- Keeping posts in step with your catches ---------- */

const PENDING = 'tt.feed.pendingUpdates';
const pending = (): string[] => {
  try {
    return JSON.parse(localStorage.getItem(PENDING) ?? '[]');
  } catch {
    return [];
  }
};
const setPending = (ids: string[]) => localStorage.setItem(PENDING, JSON.stringify([...new Set(ids)]));

/**
 * You changed a catch that's in the feed: update its post with the same
 * choices as before (spot shown or not, bait, caption). If there's no signal
 * it's done later, when the app is next online.
 */
export async function updateSharedPost(c: CatchEntry, spots: Spot[], photoChanged: boolean): Promise<void> {
  if (!state.mySharedCatchIds.includes(c.id)) return;
  try {
    if (!navigator.onLine) throw new Error('offline');
    const post = await myPostFor(c.id);
    if (!post) return; // taken down meanwhile
    const saved = savedOptions(c.id);
    await shareCatch(c, placeOf(c, spots) ?? undefined, {
      includeSpot: saved?.includeSpot ?? !!post.spot,
      includeBait: saved?.includeBait ?? !!post.bait,
      caption: post.caption ?? '',
      keepPhoto: !photoChanged,
    });
    setPending(pending().filter((id) => id !== c.id));
  } catch {
    // Photo changes are re-uploaded either way when it retries.
    setPending([...pending(), c.id]);
  }
}

async function flushPendingUpdates() {
  const ids = pending();
  if (!ids.length || !navigator.onLine || !state.userId) return;
  const { spots, catches } = allRecords();
  const liveSpots = spots.filter((s): s is Spot & { updatedAt: number } => !s.deleted);
  for (const id of ids) {
    const c = catches.find((x) => x.id === id);
    if (!c || c.deleted) {
      setPending(pending().filter((x) => x !== id));
      continue;
    }
    await updateSharedPost(c, liveSpots, true);
  }
}

/** Take a post out of the feed (yours, or anyone's if you're an admin). Comments and reactions go with it. */
export async function deletePost(post: Pick<FeedPost, 'id' | 'photoPath' | 'catchId' | 'userId'>): Promise<void> {
  need();
  const client = await getClient();
  const { error } = await client.from('posts').delete().eq('id', post.id);
  if (error) throw new Error(friendly(error));
  if (post.photoPath) void client.storage.from('feed').remove([post.photoPath]);
  set({
    posts: state.posts.filter((p) => p.id !== post.id),
    mySharedCatchIds: post.userId === state.userId ? state.mySharedCatchIds.filter((id) => id !== post.catchId) : state.mySharedCatchIds,
  });
}

/** When you delete a catch, take its post down too. */
export async function unshareCatch(catchId: string): Promise<void> {
  if (!state.mySharedCatchIds.includes(catchId)) return;
  const post = await myPostFor(catchId);
  if (post) await deletePost(post);
}

/* ---------- Comments and reactions ---------- */

export async function addComment(postId: string, body: string): Promise<void> {
  need();
  const text = body.trim().slice(0, 1000);
  if (!text) return;
  const { data, error } = await (await getClient()).from('comments').insert({ post_id: postId, body: text }).select().single();
  if (error) throw new Error(friendly(error));
  const c = toComment(data as CommentRow);
  set({ posts: state.posts.map((p) => (p.id === postId ? { ...p, comments: [...p.comments, c] } : p)) });
}

export async function deleteComment(c: FeedComment): Promise<void> {
  need();
  const { error } = await (await getClient()).from('comments').delete().eq('id', c.id);
  if (error) throw new Error(friendly(error));
  set({ posts: state.posts.map((p) => (p.id === c.postId ? { ...p, comments: p.comments.filter((x) => x.id !== c.id) } : p)) });
}

/** Add or remove your reaction. Shows straight away and undoes itself if it fails. */
export async function toggleReaction(postId: string, emoji: Reaction): Promise<void> {
  const uid = need();
  const before = state.posts;
  const post = before.find((p) => p.id === postId);
  if (!post) return;
  const had = post.reactions.some((r) => r.userId === uid && r.emoji === emoji);
  const reactions = had ? post.reactions.filter((r) => !(r.userId === uid && r.emoji === emoji)) : [...post.reactions, { userId: uid, emoji }];
  set({ posts: before.map((p) => (p.id === postId ? { ...p, reactions } : p)) });
  const client = await getClient();
  const { error } = had
    ? await client.from('reactions').delete().match({ post_id: postId, user_id: uid, emoji })
    : await client.from('reactions').insert({ post_id: postId, emoji });
  if (error && !/duplicate/i.test(error.message)) {
    set({ posts: state.posts.map((p) => (p.id === postId ? { ...p, reactions: post.reactions } : p)) });
    throw new Error(friendly(error));
  }
}

/* ---------- Feed photos (kept on the phone for offline viewing) ---------- */

const PHOTO_CACHE = 'tt-feed-photos-v1';
const photoKey = (path: string) => `${location.origin}/__tt_feed__/${path}`;
const hasCaches = () => typeof caches !== 'undefined';

async function putFeedPhoto(path: string, blob: Blob) {
  if (!hasCaches()) return;
  try {
    await (await caches.open(PHOTO_CACHE)).put(photoKey(path), new Response(blob, { headers: { 'Content-Type': 'image/jpeg' } }));
  } catch {
    /* no room: it will download again next time */
  }
}

async function feedPhoto(path: string): Promise<Blob | null> {
  if (hasCaches()) {
    const hit = await (await caches.open(PHOTO_CACHE)).match(photoKey(path));
    if (hit) return hit.blob();
  }
  const { data, error } = await (await getClient()).storage.from('feed').download(path);
  if (error || !data) return null;
  await putFeedPhoto(path, data);
  return data;
}

/** Drop cached photos of posts that are gone (keeps the cache to what's on screen). */
async function pruneFeedPhotos() {
  if (!hasCaches()) return;
  const keep = new Set(state.posts.map((p) => p.photoPath).filter(Boolean).map((p) => photoKey(p!)));
  const cache = await caches.open(PHOTO_CACHE);
  for (const req of await cache.keys()) if (!keep.has(req.url)) await cache.delete(req);
}

/** Object URL for a feed photo, revoked on unmount. */
export function useFeedPhoto(path: string | null): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!path) return setUrl(null);
    let objectUrl: string | null = null;
    let cancelled = false;
    feedPhoto(path)
      .then((blob) => {
        if (blob && !cancelled) {
          objectUrl = URL.createObjectURL(blob);
          setUrl(objectUrl);
        }
      })
      .catch(() => setUrl(null));
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [path]);
  return url;
}
