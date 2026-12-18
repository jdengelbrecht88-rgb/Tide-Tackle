import { useState, type FormEvent } from 'react';
import { isIOS, requestCode, signOut, syncNow, useCloud, verifyCode } from '../lib/cloud';
import { forgetPushForSignOut } from '../lib/push';

// Remember a pending sign-in, because iOS often closes the app while you read your email.
const PENDING = 'tt.cloud.pendingEmail';
const PENDING_MAX_MS = 15 * 60 * 1000;
function loadPending(): string {
  try {
    const p = JSON.parse(localStorage.getItem(PENDING) ?? 'null') as { email: string; at: number } | null;
    return p && Date.now() - p.at < PENDING_MAX_MS ? p.email : '';
  } catch {
    return '';
  }
}
function savePending(email: string | null) {
  try {
    if (email) localStorage.setItem(PENDING, JSON.stringify({ email, at: Date.now() }));
    else localStorage.removeItem(PENDING);
  } catch {
    /* private mode: just don't remember */
  }
}

function ago(ms: number): string {
  const s = Math.round((Date.now() - ms) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  return new Date(ms).toLocaleDateString('en-AU', { day: 'numeric', month: 'short' });
}

/** Sign in with an emailed code, and see sync status. Hidden when cloud isn't configured. */
export default function CloudCard() {
  const cloud = useCloud();
  const [email, setEmail] = useState(loadPending);
  const [code, setCode] = useState('');
  const [step, setStep] = useState<'email' | 'code'>(() => (loadPending() ? 'code' : 'email'));
  const ios = isIOS();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (cloud.status === 'off') return null;

  const send = async (e: FormEvent) => {
    e.preventDefault();
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setError('Enter your email address.');
    setBusy(true);
    setError('');
    try {
      await requestCode(email);
      savePending(email.trim());
      setStep('code');
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const verify = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await verifyCode(email, code);
      savePending(null);
      setCode('');
      setStep('email');
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  if (cloud.status === 'starting') {
    return (
      <section className="card">
        <h2>Cloud sync</h2>
        <p className="muted small">Connecting…</p>
      </section>
    );
  }

  if (cloud.userId) {
    if (loadPending()) savePending(null);
    const syncing = cloud.status === 'syncing';
    return (
      <section className="card cloud-card">
        <h2>Cloud sync <span className="cloud-on">On</span></h2>
        <p className="small">
          Signed in as <strong>{cloud.email}</strong>. Your spots, catches and photos are backed up privately and kept the same on every phone you sign in on.
        </p>
        <p className="small" role="status">
          {syncing ? 'Syncing…' : cloud.lastSyncAt ? `Last synced ${ago(cloud.lastSyncAt)}.` : 'Not synced yet.'}
        </p>
        {cloud.status === 'error' && cloud.error && <p className="error small">{cloud.error}</p>}
        <div className="toolbar">
          <button className="btn" onClick={syncNow} disabled={syncing}>Sync now</button>
          <button
            className="btn"
            onClick={() => confirm('Sign out? Your data stays on this phone; it just stops syncing.') && void forgetPushForSignOut().then(signOut)}
          >
            Sign out
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className="card cloud-card">
      <h2>Cloud sync</h2>
      <p className="small">
        Sign in to back up your spots, catches and photos automatically and use them on more than one phone. Only invited family can sign in. Your data stays private to you.
      </p>
      {step === 'email' ? (
        <form className="form" onSubmit={send}>
          <label className="field">
            <span className="field-label">Email</span>
            <input type="email" inputMode="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
          </label>
          <button className="btn primary" disabled={busy}>{busy ? 'Sending…' : ios ? 'Email me a sign-in code' : 'Email me a sign-in link'}</button>
        </form>
      ) : (
        <form className="form" onSubmit={verify}>
          <p className="small">
            We emailed <strong>{email}</strong>. It can take a minute; check junk mail too.
          </p>
          {ios ? (
            <p className="small">
              <strong>Type the 6-digit code from the email below.</strong> Don’t tap the link: on iPhone it opens Safari instead of this app.
            </p>
          ) : (
            <p className="small">
              <strong>Tap the link in the email on this phone</strong> and you'll come back here signed in, or type the 6-digit code from the email below.
            </p>
          )}
          <label className="field">
            <span className="field-label">Code</span>
            <input
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]*"
              maxLength={10}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
              placeholder="123456"
            />
          </label>
          <div className="toolbar">
            <button className="btn primary" disabled={busy || code.length < 6}>{busy ? 'Checking…' : 'Sign in'}</button>
            <button type="button" className="btn" onClick={() => { savePending(null); setStep('email'); setCode(''); setError(''); }}>Use a different email</button>
          </div>
        </form>
      )}
      {(error || cloud.error) && <p className="error small" role="alert">{error || cloud.error}</p>}
    </section>
  );
}
