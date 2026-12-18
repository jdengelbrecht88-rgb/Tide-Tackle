import { useEffect, useState, type FormEvent } from 'react';
import { BackLink, Field } from '../components/ui';
import { useCloud } from '../lib/cloud';
import { useFeed } from '../lib/feed';
import { loadFishAdmin, perPerson, saveAiSettings, type FishAdminData, type Member } from '../lib/fishAdmin';

const usd = (n: number) => `$${n.toFixed(n < 1 ? 3 : 2)}`;
const who = (m: Member | undefined) => m?.name ?? m?.email ?? 'Someone who’s left';
const when = (iso: string) => new Date(iso).toLocaleString('en-AU', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

/** Fish ID admin: spending, who's used it, and the limits. Admins only. */
export default function FishAdminPage() {
  const cloud = useCloud();
  const feed = useFeed();
  const [data, setData] = useState<FishAdminData | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      setData(await loadFishAdmin());
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    if (cloud.userId && feed.isAdmin) void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cloud.userId, feed.isAdmin]);

  const back = <BackLink href="#/family">Family</BackLink>;
  if (!cloud.userId || !feed.isAdmin) {
    return (
      <>
        {back}
        <h1>Fish ID admin</h1>
        <p className="muted">Only the app’s admin can see this page.</p>
      </>
    );
  }

  const spent = data ? data.thisMonth.reduce((t, r) => t + r.costUsd, 0) : 0;
  const cap = data?.settings.monthlyCapUsd ?? 0;
  const pct = cap > 0 ? Math.min(100, (spent / cap) * 100) : 100;
  const avg = data && data.thisMonth.length ? spent / data.thisMonth.length : 0;
  const byId = new Map(data?.members.map((m) => [m.userId, m]));

  return (
    <>
      {back}
      <header className="page-head">
        <h1>Fish ID admin</h1>
        <button className="btn" onClick={() => void load()} disabled={loading}>{loading ? 'Loading…' : 'Refresh'}</button>
      </header>
      {error && <p className="error" role="alert">{error}</p>}

      {data && (
        <>
          <section className="card">
            <h2>This month</h2>
            <div className="hero">
              {usd(spent)} <span className="muted small">of {usd(cap)} cap</span>
            </div>
            <div className={`spend-bar${pct >= 90 ? ' near' : ''}`} role="img" aria-label={`${Math.round(pct)}% of the monthly cap used`}>
              <span style={{ width: `${pct}%` }} />
            </div>
            <p className="small muted">
              {data.thisMonth.length} ID{data.thisMonth.length === 1 ? '' : 's'}
              {data.thisMonth.length > 0 && <> · about {usd(avg)} each · room for about {avg > 0 ? Math.max(0, Math.floor((cap - spent) / avg)) : '–'} more</>}
              {' '}· resets on the 1st. Last month: {usd(data.lastMonthUsd)} for {data.lastMonthCount} IDs.
            </p>
            {!data.settings.enabled && <p className="warn warn-unsafe small">Fish ID is switched off for everyone.</p>}
          </section>

          <SettingsCard initial={data.settings} onSaved={load} />

          <section className="card">
            <h2>Who’s using it</h2>
            <table className="data-table admin-table">
              <thead>
                <tr>
                  <th scope="col">Person</th>
                  <th scope="col">This month</th>
                  <th scope="col">Last 24 h</th>
                  <th scope="col">Cost</th>
                </tr>
              </thead>
              <tbody>
                {perPerson(data).map((p) => (
                  <tr key={p.member.userId}>
                    <th scope="row">
                      {p.member.name ?? <span className="muted">No name set</span>}
                      <div className="muted small admin-email">{p.member.email}</div>
                    </th>
                    <td>{p.month}</td>
                    <td className={p.last24h >= data.settings.dailyLimitPerPerson ? 'at-limit' : ''}>
                      {p.last24h}/{data.settings.dailyLimitPerPerson}
                    </td>
                    <td>{usd(p.costUsd)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          <section className="card">
            <h2>Recent IDs</h2>
            {data.thisMonth.length === 0 ? (
              <p className="muted small">Nobody has used fish ID this month yet.</p>
            ) : (
              <ul className="recent-ids">
                {data.thisMonth.slice(0, 25).map((r, i) => (
                  <li key={`${r.createdAt}-${i}`}>
                    <span>
                      <strong>{r.species || (r.species === '' ? 'No fish in photo' : '–')}</strong>
                      <span className="muted small"> · {who(byId.get(r.userId))}</span>
                    </span>
                    <span className="muted small">{when(r.createdAt)} · {usd(r.costUsd)}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </>
  );
}

function SettingsCard({ initial, onSaved }: { initial: FishAdminData['settings']; onSaved: () => Promise<void> }) {
  const [enabled, setEnabled] = useState(initial.enabled);
  const [cap, setCap] = useState(String(initial.monthlyCapUsd));
  const [daily, setDaily] = useState(String(initial.dailyLimitPerPerson));
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');

  const changed = enabled !== initial.enabled || Number(cap) !== initial.monthlyCapUsd || Number(daily) !== initial.dailyLimitPerPerson;

  const save = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMsg('');
    setError('');
    try {
      await saveAiSettings({ enabled, monthlyCapUsd: Number(cap), dailyLimitPerPerson: Number(daily) });
      setMsg('Saved. It applies to the next ID straight away.');
      await onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="card form" onSubmit={save}>
      <h2>Limits</h2>
      <label className="check">
        <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />
        <span>Fish ID switched on</span>
      </label>
      <div className="two-col">
        <Field label="Monthly cap (US$)" hint="For the whole family. 0–500.">
          <input inputMode="decimal" value={cap} onChange={(e) => setCap(e.target.value)} />
        </Field>
        <Field label="IDs per person per day" hint="In any 24 hours. 0–200.">
          <input inputMode="numeric" value={daily} onChange={(e) => setDaily(e.target.value)} />
        </Field>
      </div>
      {error && <p className="error small" role="alert">{error}</p>}
      {msg && <p className="small" role="status">{msg}</p>}
      <button className="btn primary block" type="submit" disabled={busy || !changed}>{busy ? 'Saving…' : 'Save limits'}</button>
      <p className="muted small">The cap is in US dollars, the currency Anthropic bills in.</p>
    </form>
  );
}
