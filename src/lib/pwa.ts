import { useEffect, useState } from 'react';

/**
 * Service worker registration and install helpers.
 * The worker (dist/sw.js) is only registered in production builds.
 */

type Listener = () => void;
let waiting: ServiceWorker | null = null;
/** Set when the user taps Update; only then do we reload on the worker switch. */
let updateRequested = false;
const updateListeners = new Set<Listener>();

export function registerServiceWorker() {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  window.addEventListener('load', async () => {
    try {
      const reg = await navigator.serviceWorker.register('./sw.js', { scope: './' });
      const markWaiting = (sw: ServiceWorker | null) => {
        // Only an update if a worker already controls this page.
        if (sw && navigator.serviceWorker.controller) {
          waiting = sw;
          updateListeners.forEach((l) => l());
        }
      };
      markWaiting(reg.waiting);
      reg.addEventListener('updatefound', () => {
        const sw = reg.installing;
        sw?.addEventListener('statechange', () => sw.state === 'installed' && markWaiting(sw));
      });
      // Check for a new version whenever the app comes back to the foreground.
      document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && reg.update());
      // The first install also fires controllerchange (clients.claim); don't
      // reload then, or the user loses whatever they were doing.
      let reloaded = false;
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (updateRequested && !reloaded) {
          reloaded = true;
          location.reload();
        }
      });
    } catch (e) {
      console.warn('Service worker registration failed', e);
    }
  });
  // Ask the browser not to clear our storage (logbook, photos) under pressure.
  navigator.storage?.persist?.().catch(() => undefined);
}

export function useUpdateReady(): [boolean, () => void] {
  const [ready, setReady] = useState(waiting != null);
  useEffect(() => {
    const l = () => setReady(true);
    updateListeners.add(l);
    return () => void updateListeners.delete(l);
  }, []);
  return [
    ready,
    () => {
      updateRequested = true;
      waiting?.postMessage('SKIP_WAITING');
    },
  ];
}

export function useOnline(): boolean {
  const [online, setOnline] = useState(navigator.onLine);
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);
  return online;
}

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}
let deferredPrompt: BeforeInstallPromptEvent | null = null;
const promptListeners = new Set<Listener>();
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault(); // we show our own button
  deferredPrompt = e as BeforeInstallPromptEvent;
  promptListeners.forEach((l) => l());
});
window.addEventListener('appinstalled', () => {
  deferredPrompt = null;
  promptListeners.forEach((l) => l());
});

export function isStandalone(): boolean {
  return window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
}

export function isIos(): boolean {
  const ua = navigator.userAgent;
  return /iPhone|iPad|iPod/.test(ua) || (ua.includes('Macintosh') && navigator.maxTouchPoints > 1);
}

/** 'prompt' = Android/desktop Chrome can install with a button; 'ios' = show Share-sheet steps; null = nothing to offer. */
export function useInstallOption(): { kind: 'prompt' | 'ios' | null; install: () => Promise<void> } {
  const [, force] = useState(0);
  useEffect(() => {
    const l = () => force((n) => n + 1);
    promptListeners.add(l);
    return () => void promptListeners.delete(l);
  }, []);
  if (isStandalone()) return { kind: null, install: async () => undefined };
  if (deferredPrompt) {
    return {
      kind: 'prompt',
      install: async () => {
        const p = deferredPrompt;
        if (!p) return;
        await p.prompt();
        await p.userChoice.catch(() => undefined);
        deferredPrompt = null;
        promptListeners.forEach((l) => l());
      },
    };
  }
  return { kind: isIos() ? 'ios' : null, install: async () => undefined };
}
