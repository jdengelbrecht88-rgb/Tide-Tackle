import { useEffect, useState, type FormEvent } from 'react';
import { deleteCatch, saveCatch, saveSpot, useCatches, useSpots, uid } from '../lib/records';
import { currentPosition, placeAsSpot } from '../lib/place';
import { suggestPlace } from '../api/geocode';
import { getCatchConditions } from '../api/openMeteo';
import ConditionsSummary from '../components/ConditionsSummary';
import { buildContext } from '../lib/catchContext';
import { deletePhoto, downscale, putPhoto } from '../lib/photos';
import { go, hashParams } from '../router';
import { formatDate, formatTime, nowMelbourne, todayMelbourne } from '../lib/time';
import type { CatchEntry, CatchPlace, Spot } from '../types';
import { BackLink, Field } from '../components/ui';
import { useCloud } from '../lib/cloud';
import { unshareCatch, updateSharedPost, useFeed } from '../lib/feed';
import { TRACKED_SPECIES } from '../config/species';
import { usePhotoUrl } from '../components/usePhotoUrl';
import FishIdPanel from '../components/FishIdPanel';

export default function CatchForm({ catchId }: { catchId?: string }) {
  const spots = useSpots();
  const catches = useCatches();
  const existing = catches.find((c) => c.id === catchId);
  const cloud = useCloud();
  const feed = useFeed();
  const presetSpot = hashParams().get('spot');

  const [dateTime, setDateTime] = useState(existing?.dateTime ?? nowMelbourne());
  const [spotId, setSpotId] = useState(existing?.spotId ?? presetSpot ?? spots[0]?.id ?? '');
  const [place, setPlace] = useState<CatchPlace | null>(existing?.place ?? null);
  const [locating, setLocating] = useState(false);
  // Date and spot are usually right already: show them as one line until "Change" is tapped.
  const [whenOpen, setWhenOpen] = useState(false);
  const [species, setSpecies] = useState(existing?.species ?? '');
  const [lengthCm, setLengthCm] = useState(existing?.lengthCm?.toString() ?? '');
  const [weightKg, setWeightKg] = useState(existing?.weightKg?.toString() ?? '');
  const [baitRig, setBaitRig] = useState(existing?.baitRig ?? '');
  const [notes, setNotes] = useState(existing?.notes ?? '');
  const [photo, setPhoto] = useState<Blob | null>(null);
  const [removePhoto, setRemovePhoto] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const existingPhotoUrl = usePhotoUrl(removePhoto ? null : existing?.photoId ?? null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!photo) return setPreviewUrl(null);
    const url = URL.createObjectURL(photo);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [photo]);

  const spot = spots.find((s) => s.id === spotId);
  // Quick-pick chips: this spot's targets, then species you've logged before.
  const knownSpecies = Array.from(new Set([...(spot?.targetSpecies ?? []), ...catches.map((c) => c.species)])).filter(Boolean);
  // Type-ahead list also includes every tracker species, so names match the Tracker tab.
  const allSpecies = Array.from(new Set([...knownSpecies, ...TRACKED_SPECIES.map((t) => t.name)]));

  if (catchId && !existing) {
    return (
      <>
        <BackLink href="#/log">Catches</BackLink>
        <p>Catch not found.</p>
      </>
    );
  }

  const locateMe = async () => {
    setLocating(true);
    setError('');
    try {
      const { lat, lon } = await currentPosition();
      const near = await suggestPlace(lat, lon).catch(() => null);
      setPlace({ name: near?.name ?? 'My location', lat, lon, type: near?.type ?? null });
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLocating(false);
    }
  };

  const saveAsSpot = async () => {
    if (!place?.name.trim()) return setError('Give this place a name first.');
    const s: Spot = { id: uid(), name: place.name.trim(), lat: place.lat, lon: place.lon, type: place.type ?? 'beach', targetSpecies: [], notes: '' };
    await saveSpot(s);
    setSpotId(s.id);
    setPlace(null);
  };

  const onFile = async (f: File | undefined) => {
    if (!f) return;
    try {
      setPhoto(await downscale(f));
      setRemovePhoto(false);
    } catch {
      setError('Could not read that photo.');
    }
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!place && !spot) return setError('Pick a spot, or tap “Use my location”.');
    if (place && !place.name.trim()) return setError('Give this place a name.');
    if (!species.trim()) return setError('What did you catch?');
    if (!dateTime) return setError('Set the date and time.');
    const num = (s: string) => (s.trim() === '' || !Number.isFinite(Number(s)) ? null : Number(s));
    setSaving(true);
    setError('');

    let photoId = existing?.photoId ?? null;
    try {
      if ((photo || removePhoto) && photoId) {
        await deletePhoto(photoId);
        photoId = null;
      }
      if (photo) {
        photoId = uid();
        await putPhoto(photoId, photo);
      }
    } catch {
      setError('Could not save the photo (storage may be full). The catch was not saved.');
      setSaving(false);
      return;
    }

    // Auto-attach the conditions for that hour. Re-fetch if time or spot changed.
    let conditions = existing?.conditions ?? null;
    let context = existing?.context ?? null;
    let conditionsNote: string | undefined = existing?.conditionsNote;
    const samePlace = place
      ? existing?.place?.lat === place.lat && existing?.place?.lon === place.lon
      : !existing?.place && existing?.spotId === spotId;
    const changed = !existing || existing.dateTime.slice(0, 13) !== dateTime.slice(0, 13) || !samePlace;
    if (changed || !conditions || !context) {
      try {
        const got = await getCatchConditions(place ? placeAsSpot(place, existing?.id ?? 'new') : spot!, dateTime);
        conditions = got.conditions;
        context = got.context;
        conditionsNote = conditions ? undefined : 'No forecast available for that time.';
      } catch (err) {
        if (changed) conditions = null;
        // Offline: moon and a rough time of day still work; the rest is filled in next time you save.
        if (changed || !context) context = buildContext(dateTime, [], null);
        conditionsNote = `Conditions not attached (${err instanceof Error ? err.message : 'offline'}).`;
      }
    }

    const entry: CatchEntry = {
      id: existing?.id ?? uid(),
      dateTime,
      spotId: place ? '' : spotId,
      ...(place ? { place: { ...place, name: place.name.trim() } } : {}),
      species: species.trim(),
      lengthCm: num(lengthCm),
      weightKg: num(weightKg),
      baitRig: baitRig.trim(),
      notes: notes.trim(),
      photoId,
      conditions,
      conditionsNote,
      context,
    };
    await saveCatch(entry);
    // Already in the family feed? Update the post to match (in the background).
    if (existing) void updateSharedPost(entry, spots, !!photo || removePhoto);
    go('/log');
  };

  const remove = async () => {
    const shared = !!existing && feed.mySharedCatchIds.includes(existing.id);
    if (!existing || !confirm(shared ? 'Delete this catch? Its family post will be removed too.' : 'Delete this catch?')) return;
    if (shared) await unshareCatch(existing.id).catch(() => undefined);
    if (existing.photoId) await deletePhoto(existing.photoId).catch(() => undefined);
    await deleteCatch(existing.id);
    go('/log');
  };

  const shownPhoto = previewUrl ?? existingPhotoUrl;
  const whenText = `${dateTime.slice(0, 10) === todayMelbourne() ? 'Today' : formatDate(dateTime)} ${formatTime(dateTime)}`;
  const whereText = place ? `📍 ${place.name || 'My location'}` : spot?.name ?? 'No spot yet';
  const expanded = whenOpen || (!place && !spot);

  const whenWhere = () =>
    expanded ? (
      <div className="when-where open">
          <Field label="Date & time">
            <input type="datetime-local" value={dateTime} onChange={(e) => setDateTime(e.target.value)} />
          </Field>
          {place ? (
            <div className="field">
              <span className="field-label">Where</span>
              <div className="place-card">
                <input aria-label="Place name" value={place.name} onChange={(e) => setPlace({ ...place, name: e.target.value })} maxLength={120} />
                <div className="muted small">📍 {place.lat.toFixed(5)}, {place.lon.toFixed(5)}</div>
                <div className="toolbar">
                  <button type="button" className="btn" onClick={() => void saveAsSpot()}>＋ Save as a spot</button>
                  <button type="button" className="btn" onClick={() => setPlace(null)} disabled={spots.length === 0}>Pick a spot instead</button>
                </div>
              </div>
            </div>
          ) : (
            <Field label="Spot">
              {spots.length > 0 && (
                <select value={spotId} onChange={(e) => setSpotId(e.target.value)}>
                  {spots.map((s) => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))}
                </select>
              )}
            </Field>
          )}
          {!place && (
            <button type="button" className="btn block" onClick={() => void locateMe()} disabled={locating}>
              {locating ? 'Finding you…' : '📍 Use my location'}
            </button>
          )}
        {whenOpen && (
          <button type="button" className="link-btn" onClick={() => setWhenOpen(false)}>Done</button>
        )}
      </div>
    ) : (
      <div className="when-where">
        <span>
          <strong>{whenText}</strong> · {whereText}
        </span>
        <button type="button" className="link-btn" onClick={() => setWhenOpen(true)}>Change</button>
      </div>
    );

  return (
    <>
      <BackLink href="#/log">Catches</BackLink>
      <h1>{existing ? 'Edit catch' : 'Log a catch'}</h1>
      <form className="form" onSubmit={submit}>
        {whenWhere()}
        <div className="field">
          <span className="field-label">Photo</span>
          {shownPhoto && <img className="photo-preview" src={shownPhoto} alt="Catch" />}
          <div className="toolbar photo-btns">
            <label className="btn">
              📷 {shownPhoto ? 'Retake' : 'Camera'}
              <input type="file" accept="image/*" capture="environment" hidden onChange={(e) => { void onFile(e.target.files?.[0]); e.target.value = ''; }} />
            </label>
            <label className="btn">
              🖼️ {shownPhoto ? 'Choose another' : 'From photos'}
              <input type="file" accept="image/*" hidden onChange={(e) => { void onFile(e.target.files?.[0]); e.target.value = ''; }} />
            </label>
            {shownPhoto && (
              <button type="button" className="btn" onClick={() => { setPhoto(null); setRemovePhoto(true); }}>
                Remove
              </button>
            )}
          </div>
        </div>
        <FishIdPanel
          photo={photo}
          photoId={removePhoto ? null : existing?.photoId ?? null}
          where={place?.name ?? spot?.name ?? ''}
          dateTime={dateTime}
          species={species}
          onUse={setSpecies}
        />

        <Field label="Species">
          <input list="species-list" value={species} onChange={(e) => setSpecies(e.target.value)} placeholder="e.g. Snapper" />
          <datalist id="species-list">
            {allSpecies.map((s) => (
              <option key={s} value={s} />
            ))}
          </datalist>
        </Field>
        {knownSpecies.length > 0 && (
          <div className="chips">
            {knownSpecies.slice(0, 8).map((s) => (
              <button type="button" key={s} className={`chip tap${species === s ? ' on' : ''}`} onClick={() => setSpecies(s)}>
                {s}
              </button>
            ))}
          </div>
        )}
        <div className="two-col">
          <Field label="Length (cm)">
            <input inputMode="decimal" value={lengthCm} onChange={(e) => setLengthCm(e.target.value)} />
          </Field>
          <Field label="Weight (kg)">
            <input inputMode="decimal" value={weightKg} onChange={(e) => setWeightKg(e.target.value)} />
          </Field>
        </div>
        <Field label="Bait / rig">
          <input value={baitRig} onChange={(e) => setBaitRig(e.target.value)} placeholder="Pilchard on 2-hook snell" />
        </Field>
        <Field label="Notes">
          <textarea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </Field>

        {existing?.conditions || existing?.context ? (
          <div className="field">
            <span className="field-label">Conditions when caught</span>
            <ConditionsSummary c={existing} />
          </div>
        ) : null}
        <p className="muted small">Tide, moon, wind, weather and water temperature for that hour are saved automatically.</p>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="btn primary block" type="submit" disabled={saving}>
          {saving ? 'Saving…' : 'Save catch'}
        </button>
        {existing && cloud.userId && (
          <a className="btn block" href={`#/family/share/${encodeURIComponent(existing.id)}`}>
            {feed.mySharedCatchIds.includes(existing.id) ? '✓ Shared with family · Edit post' : '👪 Share to family'}
          </a>
        )}
        {existing && (
          <button type="button" className="btn danger block" onClick={remove}>Delete catch</button>
        )}
      </form>
    </>
  );
}
