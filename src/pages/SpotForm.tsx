import { useState, type FormEvent } from 'react';
import { KEYS, useSpots, uid } from '../lib/storage';
import { go } from '../router';
import type { Spot, SpotType } from '../types';
import { BackLink, Field } from '../components/ui';

export default function SpotForm({ spotId }: { spotId?: string }) {
  const [spots, setSpots] = useSpots();
  const existing = spots.find((s) => s.id === spotId);
  const [name, setName] = useState(existing?.name ?? '');
  const [lat, setLat] = useState(existing ? String(existing.lat) : '');
  const [lon, setLon] = useState(existing ? String(existing.lon) : '');
  const [type, setType] = useState<SpotType>(existing?.type ?? 'pier');
  const [species, setSpecies] = useState(existing?.targetSpecies.join(', ') ?? '');
  const [notes, setNotes] = useState(existing?.notes ?? '');
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState('');

  if (spotId && !existing) {
    return (
      <>
        <BackLink href="#/spots">Spots</BackLink>
        <p>Spot not found.</p>
      </>
    );
  }

  const useMyLocation = () => {
    if (!navigator.geolocation) return setError('Location is not available on this device.');
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setLat(p.coords.latitude.toFixed(5));
        setLon(p.coords.longitude.toFixed(5));
        setLocating(false);
      },
      (e) => {
        setError(`Couldn't get location: ${e.message}`);
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 15000 },
    );
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const la = Number(lat);
    const lo = Number(lon);
    if (!name.trim()) return setError('Give the spot a name.');
    if (!Number.isFinite(la) || la < -90 || la > 90 || lat.trim() === '') return setError('Latitude must be between -90 and 90.');
    if (!Number.isFinite(lo) || lo < -180 || lo > 180 || lon.trim() === '') return setError('Longitude must be between -180 and 180.');
    const spot: Spot = {
      id: existing?.id ?? uid(),
      name: name.trim(),
      lat: la,
      lon: lo,
      type,
      targetSpecies: species.split(',').map((s) => s.trim()).filter(Boolean),
      notes: notes.trim(),
    };
    setSpots((prev) => (existing ? prev.map((s) => (s.id === spot.id ? spot : s)) : [...prev, spot]));
    if (existing) localStorage.removeItem(KEYS.forecastCache(spot.id)); // coords may have changed
    go(`/spots/${spot.id}`);
  };

  const remove = () => {
    if (!existing || !confirm(`Delete "${existing.name}"? Catches logged here are kept.`)) return;
    setSpots((prev) => prev.filter((s) => s.id !== existing.id));
    localStorage.removeItem(KEYS.forecastCache(existing.id));
    go('/spots');
  };

  return (
    <>
      <BackLink href={existing ? `#/spots/${existing.id}` : '#/spots'}>{existing ? existing.name : 'Spots'}</BackLink>
      <h1>{existing ? 'Edit spot' : 'New spot'}</h1>
      <form className="form" onSubmit={submit}>
        <Field label="Name">
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Altona Pier" />
        </Field>
        <div className="seg" role="radiogroup" aria-label="Spot type">
          {(['pier', 'beach', 'river'] as SpotType[]).map((t) => (
            <button type="button" key={t} role="radio" aria-checked={type === t} className={type === t ? 'on' : ''} onClick={() => setType(t)}>
              {t[0].toUpperCase() + t.slice(1)}
            </button>
          ))}
        </div>
        <div className="two-col">
          <Field label="Latitude">
            <input inputMode="decimal" value={lat} onChange={(e) => setLat(e.target.value)} placeholder="-37.86" />
          </Field>
          <Field label="Longitude">
            <input inputMode="decimal" value={lon} onChange={(e) => setLon(e.target.value)} placeholder="144.97" />
          </Field>
        </div>
        <button type="button" className="btn" onClick={useMyLocation} disabled={locating}>
          {locating ? 'Finding you…' : '📡 Use my current location'}
        </button>
        <Field label="Target species" hint="Comma separated">
          <input value={species} onChange={(e) => setSpecies(e.target.value)} placeholder="Snapper, Whiting, Calamari" />
        </Field>
        <Field label="Notes">
          <textarea rows={4} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Access, parking, best tide, rigs that work…" />
        </Field>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="btn primary block" type="submit">Save spot</button>
        {existing && (
          <button type="button" className="btn danger block" onClick={remove}>Delete spot</button>
        )}
      </form>
    </>
  );
}
