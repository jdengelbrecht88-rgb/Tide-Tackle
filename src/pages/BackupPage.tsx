import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { BackLink } from '../components/ui';
import CloudCard from '../components/CloudCard';
import { useCloud } from '../lib/cloud';
import { KEYS, useStored } from '../lib/storage';
import { useCatches, useSpots } from '../lib/records';
import {
  applyRestore,
  backupFileName,
  buildBackup,
  canShareFiles,
  deliverFile,
  parseBackup,
  planRestore,
  type RestorePlan,
} from '../lib/backup';

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const day = (ms: number) => new Date(ms).toLocaleDateString('en-AU', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });

export default function BackupPage() {
  const spots = useSpots();
  const catches = useCatches();
  const photoCount = catches.filter((c) => c.photoId).length;
  const [lastBackupAt, setLastBackupAt] = useStored<number | null>(KEYS.lastBackupAt, null);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [plan, setPlan] = useState<RestorePlan | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const share = canShareFiles();
  const cloud = useCloud();
  const notice = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (message || error) notice.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [message, error]);

  const exportFile = async (kind: 'full' | 'spots', preferShare: boolean) => {
    setBusy(kind);
    setError('');
    setMessage('');
    try {
      const data = await buildBackup(kind);
      const file = new File([JSON.stringify(data)], backupFileName(kind), { type: 'application/json' });
      const how = await deliverFile(file, preferShare);
      if (how === 'cancelled') return;
      if (kind === 'full') setLastBackupAt(Date.now());
      const size = file.size > 1e6 ? `${(file.size / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(file.size / 1e3))} KB`;
      setMessage(
        how === 'shared'
          ? `Backup shared (${size}).`
          : `Saved ${file.name} (${size}) to your Downloads. Copy it somewhere safe, such as Google Drive or email.`,
      );
    } catch (e) {
      setError(`Couldn't make the backup: ${e instanceof Error ? e.message : e}`);
    } finally {
      setBusy(null);
    }
  };

  const pickFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError('');
    setMessage('');
    setPlan(null);
    try {
      setPlan(await planRestore(parseBackup(await file.text())));
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const restore = async () => {
    if (!plan) return;
    setBusy('restore');
    try {
      await applyRestore(plan);
      const s = plan.spots;
      const c = plan.catches;
      setMessage(
        `Restored: ${plural(s.added, 'new spot')}, ${plural(c.added, 'new catch', 'new catches')}` +
          (s.updated + c.updated ? `, ${s.updated + c.updated} updated` : '') +
          (s.deleted + c.deleted ? `, ${s.deleted + c.deleted} removed` : '') +
          '.',
      );
      setPlan(null);
    } catch (e) {
      setError(`Restore failed, nothing was changed: ${e instanceof Error ? e.message : e}`);
    } finally {
      setBusy(null);
    }
  };

  const nothingToDo = plan && plan.spots.toWrite.length + plan.catches.toWrite.length + plan.newPhotos.length === 0;

  return (
    <>
      <BackLink href="#/log">Catches</BackLink>
      <h1>Backup &amp; sync</h1>

      <CloudCard />

      <section className="card">
        <div className="muted small">On this phone</div>
        <div className="backup-counts">
          <span><strong>{spots.length}</strong> {spots.length === 1 ? 'spot' : 'spots'}</span>
          <span><strong>{catches.length}</strong> {catches.length === 1 ? 'catch' : 'catches'}</span>
          <span><strong>{photoCount}</strong> {photoCount === 1 ? 'photo' : 'photos'}</span>
        </div>
        <p className="muted small">
          {cloud.userId
            ? 'Also backed up to the cloud while you’re signed in. A backup file is still a good extra copy.'
            : 'Everything is stored only on this phone. Uninstalling the app or clearing the browser’s data deletes it, so keep a backup somewhere else.'}
        </p>
        <p className="small">
          Last backup: <strong>{lastBackupAt ? day(lastBackupAt) : 'never'}</strong>
        </p>
      </section>

      <div ref={notice}>
        {message && <p className="success" role="status">{message}</p>}
        {error && <p className="error" role="alert">{error}</p>}
      </div>

      <h2>Back up</h2>
      <section className="card">
        <p>One file with all your spots, catches and photos.</p>
        <div className="toolbar">
          {share && (
            <button className="btn primary" disabled={!!busy} onClick={() => exportFile('full', true)}>
              {busy === 'full' ? 'Preparing…' : 'Share backup…'}
            </button>
          )}
          <button className={`btn${share ? '' : ' primary'}`} disabled={!!busy} onClick={() => exportFile('full', false)}>
            {busy === 'full' && !share ? 'Preparing…' : 'Download backup'}
          </button>
        </div>
        <p className="muted small">
          {share ? 'Share sends it to Google Drive, email or a chat. ' : ''}Download saves it to this phone's Downloads folder.
        </p>
      </section>

      <section className="card">
        <p>
          <strong>Share your spots</strong> with family: a small file with just your spots (no catches or photos). They restore it on their phone to add your spots.
        </p>
        <button className="btn" disabled={!!busy} onClick={() => exportFile('spots', share)}>
          {busy === 'spots' ? 'Preparing…' : share ? 'Share spots…' : 'Download spots file'}
        </button>
      </section>

      <h2>Restore</h2>
      <section className="card">
        <p>Load a backup or spots file. New items are added, newer versions replace older ones, and nothing is duplicated. Your current data is kept.</p>
        <input ref={fileInput} type="file" accept=".json,application/json,text/plain" hidden onChange={pickFile} />
        <button className="btn" disabled={!!busy} onClick={() => fileInput.current?.click()}>
          Choose backup file…
        </button>

        {plan && (
          <div className="restore-plan">
            <div className="muted small">
              {plan.backup.kind === 'spots' ? 'Spots file' : 'Backup'}
              {plan.backup.exportedAt && ` from ${day(Date.parse(plan.backup.exportedAt))}`}
            </div>
            <ul className="plain small">
              <li>Spots: {plan.spots.added} new, {plan.spots.updated} newer than yours, {plan.spots.unchanged} already here</li>
              {plan.backup.kind !== 'spots' && (
                <li>Catches: {plan.catches.added} new, {plan.catches.updated} newer than yours, {plan.catches.unchanged} already here</li>
              )}
              {plan.spots.deleted + plan.catches.deleted > 0 && (
                <li>{plan.spots.deleted + plan.catches.deleted} deleted in the backup, so they'll be removed here too</li>
              )}
              {plan.newPhotos.length > 0 && <li>Photos: {plan.newPhotos.length} new</li>}
            </ul>
            <div className="toolbar">
              <button className="btn primary" disabled={!!busy || !!nothingToDo} onClick={restore}>
                {busy === 'restore' ? 'Restoring…' : nothingToDo ? 'Nothing new to restore' : 'Restore'}
              </button>
              <button className="btn" onClick={() => setPlan(null)}>Cancel</button>
            </div>
          </div>
        )}
      </section>
    </>
  );
}
