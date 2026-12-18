/**
 * Phone notifications for new family posts (Web Push).
 *
 * Each phone that turns them on saves a push subscription in the cloud
 * (public.push_subscriptions). When someone shares a new catch, the app asks
 * the `push` Edge Function to tell everyone else; the service worker shows it.
 *
 * iPhone: only works once the app is on the Home Screen (iOS 16.4+), and the
 * permission prompt must come from a tap.
 */
import { useEffect, useState, useSyncExternalStore } from 'react';
import { friendly, getClient, getCloud, isIOS } from './cloud';

export type PushStatus = 'unsupported' | 'needs-install' | 'denied' | 'off' | 'on' | 'dev';

const KEY_CACHE = 'tt.push.publicKey';
let status: PushStatus = 'off';
const listeners = new Set<() => void>();
function setStatus(s: PushStatus) {
  status = s;
  listeners.forEach((l) => l());
}

export function usePushStatus(): PushStatus {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => void listeners.delete(l);
    },
    () => status,
  );
}

const standalone = () =>
  window.matchMedia?.('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true;

function baseStatus(): PushStatus | null {
  const supported = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  if (!supported) return isIOS() && !standalone() ? 'needs-install' : 'unsupported';
  if (!import.meta.env.PROD) return 'dev';
  if (Notification.permission === 'denied') return 'denied';
  return null;
}

async function registration(): Promise<ServiceWorkerRegistration> {
  const reg = await Promise.race([
    navigator.serviceWorker.ready,
    new Promise<never>((_, no) => setTimeout(() => no(new Error('The app is still installing. Try again in a moment.')), 10_000)),
  ]);
  return reg;
}

async function publicKey(): Promise<string> {
  const cached = localStorage.getItem(KEY_CACHE);
  if (cached) return cached;
  const { data, error } = await (await getClient()).functions.invoke('push', { body: { action: 'key' } });
  if (error || !data?.publicKey) throw new Error('Couldn’t reach the notification service. Try again shortly.');
  localStorage.setItem(KEY_CACHE, data.publicKey);
  return data.publicKey as string;
}

function toBytes(b64url: string): Uint8Array {
  const b = atob(b64url.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((b64url.length + 3) % 4));
  return Uint8Array.from(b, (c) => c.charCodeAt(0));
}

async function saveSubscription(sub: PushSubscription) {
  const j = sub.toJSON();
  const { error } = await (await getClient())
    .from('push_subscriptions')
    .upsert({ endpoint: j.endpoint, p256dh: j.keys?.p256dh, auth: j.keys?.auth }, { onConflict: 'user_id,endpoint' });
  if (error) throw new Error(friendly(error));
}

/** Work out the current state, and re-save this phone's subscription if it's on. Call when signed in. */
export async function refreshPush(): Promise<void> {
  const base = baseStatus();
  if (base) return setStatus(base);
  try {
    const reg = await registration();
    const sub = await reg.pushManager.getSubscription();
    if (sub && Notification.permission === 'granted' && getCloud().userId) {
      setStatus('on');
      await saveSubscription(sub).catch(() => undefined); // keep the cloud copy current
    } else setStatus('off');
  } catch {
    setStatus('off');
  }
}

/** Turn notifications on for this phone. Must be called from a tap. */
export async function enablePush(): Promise<void> {
  const base = baseStatus();
  if (base) {
    setStatus(base);
    if (base === 'dev') throw new Error('Notifications only work in the installed app.');
    return;
  }
  if (!getCloud().userId) throw new Error('Sign in first.');
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    setStatus(permission === 'denied' ? 'denied' : 'off');
    return;
  }
  const reg = await registration();
  const key = await publicKey();
  let sub = await reg.pushManager.getSubscription();
  // A subscription made with a different key can't be reused.
  const current = sub?.options.applicationServerKey;
  if (sub && current && btoa(String.fromCharCode(...new Uint8Array(current))) !== btoa(String.fromCharCode(...toBytes(key)))) {
    await sub.unsubscribe();
    sub = null;
  }
  sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toBytes(key) as BufferSource });
  await saveSubscription(sub);
  setStatus('on');
}

/** Turn notifications off for this phone. */
export async function disablePush(): Promise<void> {
  try {
    const reg = await registration();
    const sub = await reg.pushManager.getSubscription();
    if (sub) {
      if (getCloud().userId) await (await getClient()).from('push_subscriptions').delete().eq('endpoint', sub.endpoint);
      await sub.unsubscribe();
    }
  } finally {
    await refreshPush();
  }
}

/** Before signing out: stop this phone getting the signed-out person's notifications. */
export async function forgetPushForSignOut(): Promise<void> {
  if (status !== 'on') return;
  try {
    const sub = await (await registration()).pushManager.getSubscription();
    if (sub) await (await getClient()).from('push_subscriptions').delete().eq('endpoint', sub.endpoint);
  } catch {
    /* offline: the server drops dead subscriptions on its own */
  }
}

export async function sendTestPush(): Promise<void> {
  const { error } = await (await getClient()).functions.invoke('push', { body: { action: 'test' } });
  if (error) {
    let msg = 'Couldn’t send a test. Try again shortly.';
    try {
      msg = (await (error as { context?: Response }).context?.json())?.error ?? msg;
    } catch {
      /* keep default */
    }
    throw new Error(msg);
  }
}

/** Tell the rest of the family about a new post. Best effort: posting still works if this fails. */
export async function announcePost(postId: string): Promise<void> {
  // The server only announces a post once, so retrying is safe.
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const { error } = await (await getClient()).functions.invoke('push', { body: { action: 'post', postId } });
      if (!error) return;
    } catch {
      /* try again */
    }
    await new Promise((ok) => setTimeout(ok, 3000 * (attempt + 1)));
  }
}

/** Re-check when the app comes back (permission may have changed in Settings). */
export function usePushRefresh() {
  const [, force] = useState(0);
  useEffect(() => {
    const on = () => document.visibilityState === 'visible' && void refreshPush().then(() => force((n) => n + 1));
    document.addEventListener('visibilitychange', on);
    return () => document.removeEventListener('visibilitychange', on);
  }, []);
}
