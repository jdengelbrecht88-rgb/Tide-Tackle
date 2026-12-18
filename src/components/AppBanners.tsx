import { useEffect, useState } from 'react';
import { KEYS, useStored } from '../lib/storage';
import { useStorageError } from '../lib/records';
import { useInstallOption, useOnline, useUpdateReady } from '../lib/pwa';

/** Offline notice, "update ready" prompt and the install hint, shown above every page. */
export default function AppBanners({ showInstall }: { showInstall: boolean }) {
  const online = useOnline();
  const storageError = useStorageError();
  const [updateReady, applyUpdate] = useUpdateReady();
  const { kind, install } = useInstallOption();
  const [dismissed, setDismissed] = useStored<boolean>(KEYS.installDismissed, false);
  // Full banner on the first visit only; after that a one-line link that opens it.
  const [seenAt] = useState(() => Number(localStorage.getItem(KEYS.installSeen) ?? 0));
  const [expanded, setExpanded] = useState(false);
  useEffect(() => {
    if (showInstall && kind && !seenAt) localStorage.setItem(KEYS.installSeen, String(Date.now()));
  }, [showInstall, kind, seenAt]);
  useEffect(() => {
    const done = () => setDismissed(true);
    window.addEventListener('appinstalled', done);
    return () => window.removeEventListener('appinstalled', done);
  }, [setDismissed]);
  const compact = !!seenAt && !expanded;

  return (
    <>
      {storageError && (
        <div className="banner banner-offline" role="alert">
          <span>{storageError}</span>
        </div>
      )}
      {!online && (
        <div className="banner banner-offline" role="status">
          <span><strong>Offline</strong> · showing saved data. New forecasts load back in signal.</span>
        </div>
      )}
      {updateReady && (
        <div className="banner" role="status">
          <span>A new version of Tide &amp; Tackle is ready.</span>
          <button className="btn primary small-btn" onClick={applyUpdate}>Update</button>
        </div>
      )}
      {showInstall && kind && !dismissed && compact && (
        <button className="install-link" onClick={() => setExpanded(true)}>
          📲 Install Tide &amp; Tackle as an app <span aria-hidden>›</span>
        </button>
      )}
      {showInstall && kind && !dismissed && !compact && (
        <div className="banner banner-install">
          {kind === 'prompt' ? (
            <>
              <span>Install Tide &amp; Tackle on this phone so it opens like an app and works offline.</span>
              <span className="banner-actions">
                <button className="btn primary small-btn" onClick={install}>Install</button>
                <button className="btn small-btn" onClick={() => setDismissed(true)}>Not now</button>
              </span>
            </>
          ) : (
            <>
              <span>
                To install on iPhone: tap <strong>Share</strong> <ShareIcon /> then <strong>Add to Home Screen</strong>. Install before you log catches: the home-screen app keeps its own data, separate from Safari.
              </span>
              <span className="banner-actions">
                <button className="btn small-btn" onClick={() => setDismissed(true)}>Got it</button>
              </span>
            </>
          )}
        </div>
      )}
    </>
  );
}

function ShareIcon() {
  return (
    <svg className="share-icon" width="16" height="18" viewBox="0 0 16 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-label="Share icon">
      <path d="M8 13V1M4 5l4-4 4 4" />
      <path d="M5 8H2v11h12V8h-3" />
    </svg>
  );
}
