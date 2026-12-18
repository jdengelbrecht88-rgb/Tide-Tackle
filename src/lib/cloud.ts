/**
 * Sign-in and background sync scheduling for the optional cloud (Supabase).
 * Does nothing unless src/config/cloud.ts has a project URL and key.
 *
 * Sign-in: we email a link (and a 6-digit code, if the project's email
 * template includes one). The link brings you back to the app signed in;
 * the code can be typed straight into the installed app. Only people added
 * in the Supabase dashboard can sign in (sign-ups are off).
 *
 * Links use the PKCE flow: the phone keeps a secret when it asks, and the
 * link only works on the same phone and browser. Supabase adds `?code=…`
 * to the app's address, which we clean up after signing in.
 */
import { useSyncExternalStore } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { cloudConfigured, SUPABASE_ANON_KEY, SUPABASE_URL } from '../config/cloud';
import { onLocalWrite } from './records';
import { supabaseRemote } from './remote';
import { syncOnce } from './sync';

export type CloudStatus = 'off' | 'starting' | 'signed-out' | 'idle' | 'syncing' | 'error';

interface CloudState {
  status: CloudStatus;
  email: string | null;
  userId: string | null;
  lastSyncAt: number | null;
  error: string | null;
}

let state: CloudState = { status: cloudConfigured ? 'starting' : 'off', email: null, userId: null, lastSyncAt: null, error: null };
const listeners = new Set<() => void>();
const set = (patch: Partial<CloudState>) => {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
};

export const getCloud = (): CloudState => state;
export function subscribeCloud(fn: () => void): () => void {
  listeners.add(fn);
  return () => void listeners.delete(fn);
}

export function useCloud(): CloudState {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => void listeners.delete(l);
    },
    () => state,
  );
}

let clientPromise: Promise<SupabaseClient> | null = null;
export function getClient(): Promise<SupabaseClient> {
  clientPromise ??= import('@supabase/supabase-js').then(({ createClient }) =>
    createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce' },
    }),
  );
  return clientPromise;
}

const lastSyncKey = (uid: string) => `tt.lastSync.${uid}`;

/** Start listening for sign-in changes and schedule syncs. Call once at startup. */
export async function startCloud(): Promise<void> {
  if (!cloudConfigured) return;
  // A sign-in link lands on the app with ?code=… (or ?error=…).
  const params = new URLSearchParams(location.search);
  const fromLink = params.has('code') || params.has('error_description');
  const linkError = params.get('error_description');
  try {
    const client = await getClient();
    const init = await client.auth.initialize();
    if (fromLink) {
      history.replaceState(null, '', `${location.pathname}#/backup`);
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    }
    const apply = (session: { user: { id: string; email?: string } } | null) => {
      if (session) {
        const uid = session.user.id;
        const last = Number(localStorage.getItem(lastSyncKey(uid))) || null;
        const changedUser = state.userId !== uid;
        set({ email: session.user.email ?? null, userId: uid, lastSyncAt: last, status: state.status === 'syncing' ? 'syncing' : 'idle', error: null });
        if (changedUser) scheduleSync(0);
      } else {
        set({ status: 'signed-out', email: null, userId: null, lastSyncAt: null, error: null });
      }
    };
    const { data } = await client.auth.getSession();
    apply(data.session);
    if (fromLink && !data.session) {
      set({ error: friendly(linkError ?? init.error?.message ?? 'That sign-in link didn’t work.') });
    }
    client.auth.onAuthStateChange((_event, session) => apply(session));
  } catch (e) {
    set({ status: 'error', error: e instanceof Error ? e.message : String(e) });
  }

  onLocalWrite(() => scheduleSync(4000));
  window.addEventListener('online', () => scheduleSync(0));
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && scheduleSync(1000));
  setInterval(() => document.visibilityState === 'visible' && scheduleSync(0), 5 * 60_000);
}

let timer: ReturnType<typeof setTimeout> | null = null;
let running = false;
let again = false;

export function scheduleSync(delayMs: number) {
  if (!state.userId) return;
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => void runSync(), delayMs);
}

async function runSync() {
  timer = null;
  if (!state.userId || !navigator.onLine) return;
  if (running) {
    again = true;
    return;
  }
  running = true;
  set({ status: 'syncing', error: null });
  try {
    const client = await getClient();
    await syncOnce(supabaseRemote(client, state.userId));
    const now = Date.now();
    localStorage.setItem(lastSyncKey(state.userId), String(now));
    set({ status: 'idle', lastSyncAt: now });
  } catch (e) {
    set({ status: 'error', error: friendly(e) });
  } finally {
    running = false;
    if (again) {
      again = false;
      scheduleSync(500);
    }
  }
}

export const syncNow = () => scheduleSync(0);

export function friendly(e: unknown): string {
  const msg = e instanceof Error ? e.message : String(e);
  if (/signups not allowed|user not found/i.test(msg)) return 'That email isn’t on the family list yet. Ask whoever runs the app to invite you.';
  if (/expired|invalid/i.test(msg) && /token|otp|code/i.test(msg)) return 'That code is wrong or has expired. Ask for a new one.';
  if (/rate limit|too many/i.test(msg)) return 'Too many code emails just now. Wait a few minutes and try again.';
  if (/code verifier|flow state|pkce/i.test(msg))
    return isIOS()
      ? 'On iPhone the link opens outside the app. Go back to the Tide & Tackle app and type the 6-digit code from the email instead.'
      : 'Open the sign-in link on the same phone you asked from (and in Chrome or Safari, not another app’s browser), or type the 6-digit code from the email in the app.';
  if (/expired|invalid/i.test(msg) && /link|email/i.test(msg)) return 'That sign-in link has expired or was already used. Ask for a new one.';
  if (/failed to fetch|network/i.test(msg)) return 'No connection to the cloud right now. It will try again when you have signal.';
  return msg;
}

/** iPhones and iPads (iPadOS reports itself as a Mac with touch). Installed web apps there can't take email links. */
export function isIOS(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
}

export async function requestCode(email: string): Promise<void> {
  const client = await getClient();
  const { error } = await client.auth.signInWithOtp({
    email: email.trim(),
    // Come back to this app's own address (works for GitHub Pages and local testing).
    options: { shouldCreateUser: false, emailRedirectTo: `${location.origin}${location.pathname}` },
  });
  if (error) throw new Error(friendly(error));
}

export async function verifyCode(email: string, code: string): Promise<void> {
  const client = await getClient();
  const { error } = await client.auth.verifyOtp({ email: email.trim(), token: code.trim(), type: 'email' });
  if (error) throw new Error(friendly(error));
}

/** Sign out. Your data stays on this phone. */
export async function signOut(): Promise<void> {
  const client = await getClient();
  await client.auth.signOut();
}
