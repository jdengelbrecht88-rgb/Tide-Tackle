/**
 * Sign-in and background sync scheduling for the optional cloud (Supabase).
 * Does nothing unless src/config/cloud.ts has a project URL and key.
 *
 * Sign-in uses a 6-digit code emailed to you (not a link), so it works
 * inside the installed app: a link would open in the browser instead.
 * Only people you've invited in the Supabase dashboard can sign in.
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
function getClient(): Promise<SupabaseClient> {
  clientPromise ??= import('@supabase/supabase-js').then(({ createClient }) =>
    createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false } }),
  );
  return clientPromise;
}

const lastSyncKey = (uid: string) => `tt.lastSync.${uid}`;

/** Start listening for sign-in changes and schedule syncs. Call once at startup. */
export async function startCloud(): Promise<void> {
  if (!cloudConfigured) return;
  try {
    const client = await getClient();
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

function friendly(e: unknown): string {
  const msg = e instanceof Error ? e.message : String(e);
  if (/signups not allowed|user not found/i.test(msg)) return 'That email isn’t on the family list yet. Ask whoever runs the app to invite you.';
  if (/expired|invalid/i.test(msg) && /token|otp|code/i.test(msg)) return 'That code is wrong or has expired. Ask for a new one.';
  if (/rate limit|too many/i.test(msg)) return 'Too many code emails just now. Wait a few minutes and try again.';
  if (/failed to fetch|network/i.test(msg)) return 'No connection to the cloud right now. It will try again when you have signal.';
  return msg;
}

export async function requestCode(email: string): Promise<void> {
  const client = await getClient();
  const { error } = await client.auth.signInWithOtp({ email: email.trim(), options: { shouldCreateUser: false } });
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
