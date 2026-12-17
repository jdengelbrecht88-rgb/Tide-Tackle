import { useState, type FormEvent } from 'react';
import { useChecklistTemplate, useSpots, useTrips, uid } from '../lib/storage';
import { go } from '../router';
import { formatDate, todayMelbourne } from '../lib/time';
import { Field } from '../components/ui';

export default function TripsPage() {
  const [trips, setTrips] = useTrips();
  const [spots] = useSpots();
  const [template, setTemplate] = useChecklistTemplate();
  const [name, setName] = useState('');
  const [date, setDate] = useState(todayMelbourne());
  const [spotId, setSpotId] = useState('');
  const [editingTemplate, setEditingTemplate] = useState(false);
  const [newItem, setNewItem] = useState('');

  const create = (e: FormEvent) => {
    e.preventDefault();
    const spot = spots.find((s) => s.id === spotId);
    const id = uid();
    setTrips((prev) => [
      {
        id,
        name: name.trim() || `${spot?.name ?? 'Trip'} — ${formatDate(date)}`,
        date,
        spotId: spot?.id ?? null,
        items: template.map((label) => ({ id: uid(), label, checked: false })),
        createdAt: Date.now(),
      },
      ...prev,
    ]);
    go(`/trips/${id}`);
  };

  const sorted = [...trips].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);

  return (
    <>
      <h1>Trips &amp; tackle</h1>
      <form className="card form" onSubmit={create}>
        <h2>New trip checklist</h2>
        <Field label="Trip name (optional)">
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Dawn snapper session" />
        </Field>
        <div className="two-col">
          <Field label="Date">
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <Field label="Spot">
            <select value={spotId} onChange={(e) => setSpotId(e.target.value)}>
              <option value="">—</option>
              {spots.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          </Field>
        </div>
        <button className="btn primary block" type="submit">Start checklist</button>
      </form>

      {sorted.length > 0 && <h2>Your trips</h2>}
      <ul className="list">
        {sorted.map((t) => {
          const done = t.items.filter((i) => i.checked).length;
          return (
            <li key={t.id} className="card">
              <a className="card-link" href={`#/trips/${t.id}`}>
                <h2>{t.name}</h2>
                <div className="muted small">
                  {formatDate(t.date)} · {done}/{t.items.length} packed
                </div>
                <div className="progress" aria-hidden>
                  <span style={{ width: `${t.items.length ? (done / t.items.length) * 100 : 0}%` }} />
                </div>
              </a>
            </li>
          );
        })}
      </ul>

      <section className="card">
        <div className="chart-head">
          <h2>Default checklist</h2>
          <button className="btn small-btn" onClick={() => setEditingTemplate((v) => !v)}>
            {editingTemplate ? 'Done' : 'Edit'}
          </button>
        </div>
        <p className="muted small">New trips start with these items.</p>
        {editingTemplate && (
          <>
            <ul className="template-list">
              {template.map((t, i) => (
                <li key={`${t}-${i}`}>
                  <span>{t}</span>
                  <button className="btn small-btn" aria-label={`Remove ${t}`} onClick={() => setTemplate(template.filter((_, j) => j !== i))}>
                    ✕
                  </button>
                </li>
              ))}
            </ul>
            <form
              className="inline-add"
              onSubmit={(e) => {
                e.preventDefault();
                if (newItem.trim()) setTemplate([...template, newItem.trim()]);
                setNewItem('');
              }}
            >
              <input value={newItem} onChange={(e) => setNewItem(e.target.value)} placeholder="Add item" aria-label="New checklist item" />
              <button className="btn" type="submit">Add</button>
            </form>
          </>
        )}
        {!editingTemplate && <p className="small">{template.length} items</p>}
      </section>
    </>
  );
}
