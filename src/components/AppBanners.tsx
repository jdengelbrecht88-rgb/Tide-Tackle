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
      {showInstall && kind && !dismissed && (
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
