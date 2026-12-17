import { useEffect, useRef, useState, type FormEvent } from 'react';
import { KEYS, useSpots, uid } from '../lib/storage';
import { go, hashParams } from '../router';
import { suggestPlace } from '../api/geocode';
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
  const [lookup, setLookup] = useState<'idle' | 'busy' | 'done' | 'none' | 'failed'>('idle');
  // Only auto-fill fields the person hasn't typed in themselves.
  const touched = useRef({ name: !!existing, type: !!existing });

  const suggestFor = async (la: number, lo: number) => {
    setLookup('busy');
    try {
      const s = await suggestPlace(la, lo);
      if (!s) return setLookup('none');
      if (!touched.current.name) setName(s.name);
      if (s.type && !touched.current.type) setType(s.type);
      setLookup('done');
    } catch {
      setLookup('failed');
    }
  };

  // Coming from the map ("press and hold"): #/spots/new?lat=..&lon=..
  useEffect(() => {
    if (existing) return;
    const p = hashParams();
    const la = Number(p.get('lat'));
    const lo = Number(p.get('lon'));
    if (p.get('lat') && p.get('lon') && Number.isFinite(la) && Number.isFinite(lo)) {
      setLat(la.toFixed(5));
      setLon(lo.toFixed(5));
      suggestFor(la, lo);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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
        if (!existing || !touched.current.name) suggestFor(p.coords.latitude, p.coords.longitude);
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
          <input
            value={name}
            onChange={(e) => {
              touched.current.name = true;
              setName(e.target.value);
            }}
            placeholder="e.g. Altona Pier"
          />
        </Field>
        <div className="seg" role="radiogroup" aria-label="Spot type">
          {(['pier', 'beach', 'river'] as SpotType[]).map((t) => (
            <button type="button" key={t} role="radio" aria-checked={type === t} className={type === t ? 'on' : ''} onClick={() => {
                touched.current.type = true;
                setType(t);
              }}>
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
        {lookup === 'busy' && <p className="muted small" role="status">Looking up the place name…</p>}
        {lookup === 'done' && <p className="muted small" role="status">Name and type suggested from OpenStreetMap — change them if you like.</p>}
        {lookup === 'none' && <p className="muted small" role="status">No place name found here — type one in.</p>}
        {lookup === 'failed' && <p className="muted small" role="status">Couldn't look up a place name (offline?) — type one in.</p>}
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
