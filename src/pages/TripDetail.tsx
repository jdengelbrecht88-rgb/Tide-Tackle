import { useState } from 'react';
import { useSpots, useTrips, uid } from '../lib/storage';
import { go } from '../router';
import { formatDate } from '../lib/time';
import { BackLink } from '../components/ui';
import type { Trip } from '../types';

export default function TripDetail({ tripId }: { tripId: string }) {
  const [trips, setTrips] = useTrips();
  const [spots] = useSpots();
  const [newItem, setNewItem] = useState('');
  const trip = trips.find((t) => t.id === tripId);

  if (!trip) {
    return (
      <>
        <BackLink href="#/trips">Trips</BackLink>
        <p>Trip not found.</p>
      </>
    );
  }

  const spot = spots.find((s) => s.id === trip.spotId);
  const update = (fn: (t: Trip) => Trip) => setTrips((prev) => prev.map((t) => (t.id === trip.id ? fn(t) : t)));
  const done = trip.items.filter((i) => i.checked).length;

  return (
    <>
      <BackLink href="#/trips">Trips</BackLink>
      <h1>{trip.name}</h1>
      <p className="muted">
        {formatDate(trip.date)}
        {spot && (
          <>
            {' · '}
            <a href={`#/spots/${spot.id}`}>{spot.name} conditions →</a>
          </>
        )}
      </p>
      <div className="progress big-progress" aria-label={`${done} of ${trip.items.length} packed`}>
        <span style={{ width: `${trip.items.length ? (done / trip.items.length) * 100 : 0}%` }} />
      </div>
      <p className="small">
        {done}/{trip.items.length} packed {done === trip.items.length && trip.items.length > 0 && '— all set, go get em! 🎣'}
      </p>

      <ul className="checklist">
        {trip.items.map((item) => (
          <li key={item.id}>
            <label className={item.checked ? 'checked' : ''}>
              <input
                type="checkbox"
                checked={item.checked}
                onChange={() =>
                  update((t) => ({ ...t, items: t.items.map((i) => (i.id === item.id ? { ...i, checked: !i.checked } : i)) }))
                }
              />
              <span>{item.label}</span>
            </label>
            <button
              className="btn small-btn ghost"
              aria-label={`Remove ${item.label}`}
              onClick={() => update((t) => ({ ...t, items: t.items.filter((i) => i.id !== item.id) }))}
            >
              ✕
            </button>
          </li>
        ))}
      </ul>

      <form
        className="inline-add"
        onSubmit={(e) => {
          e.preventDefault();
          if (!newItem.trim()) return;
          update((t) => ({ ...t, items: [...t.items, { id: uid(), label: newItem.trim(), checked: false }] }));
          setNewItem('');
        }}
      >
        <input value={newItem} onChange={(e) => setNewItem(e.target.value)} placeholder="Add an item for this trip" aria-label="New item" />
        <button className="btn" type="submit">Add</button>
      </form>

      <div className="toolbar spaced">
        <button className="btn" onClick={() => update((t) => ({ ...t, items: t.items.map((i) => ({ ...i, checked: false })) }))}>
          Untick all
        </button>
        <button
          className="btn danger"
          onClick={() => {
            if (!confirm('Delete this trip?')) return;
            setTrips((prev) => prev.filter((t) => t.id !== trip.id));
            go('/trips');
          }}
        >
          Delete trip
        </button>
      </div>
    </>
  );
}
