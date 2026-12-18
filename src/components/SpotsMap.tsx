import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type { Spot } from '../types';
import { go } from '../router';
import { SpotIcon } from './Icon';
import { mapsUrl } from '../lib/place';

/**
 * Map of your spots, using free OpenStreetMap tiles (no API key).
 * OSM tile policy: fine for light personal use, attribution required.
 * https://operations.osmfoundation.org/policies/tiles/
 */
const TILES = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const MELBOURNE: L.LatLngTuple = [-37.86, 144.95];

function pinIcon(spot: Spot, selected: boolean) {
  const label = document.createElement('span');
  label.textContent = spot.name; // textContent: spot names are user text, never HTML
  return L.divIcon({
    className: '',
    html: `<div class="map-pin${selected ? ' selected' : ''}"><span class="map-pin-label">${label.innerHTML}</span><svg width="30" height="38" viewBox="0 0 30 38" aria-hidden="true"><path d="M15 37C15 37 2 23 2 14a13 13 0 0 1 26 0c0 9-13 23-13 23z" stroke="#0b1620" stroke-width="2"/><circle cx="15" cy="14" r="5" fill="#0b1620"/></svg></div>`,
    iconSize: [0, 0],
    iconAnchor: [0, 0],
  });
}

export default function SpotsMap({ spots }: { spots: Spot[] }) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const markers = useRef<L.LayerGroup | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState('');

  // Create the map once.
  useEffect(() => {
    if (!el.current || map.current) return;
    const m = L.map(el.current, { zoomControl: false, attributionControl: true });
    L.tileLayer(TILES, {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors',
    }).addTo(m);
    markers.current = L.layerGroup().addTo(m);
    // Tapping empty map closes the spot card.
    m.on('click', () => setSelectedId(null));
    // Long-press on touch (or right-click) adds a spot at that point.
    m.on('contextmenu', (e: L.LeafletMouseEvent) => {
      go(`/spots/new?lat=${e.latlng.lat.toFixed(5)}&lon=${e.latlng.lng.toFixed(5)}`);
    });
    m.on('locationfound', (e: L.LocationEvent) => {
      setLocating(false);
      m.setView(e.latlng, 14);
      L.circleMarker(e.latlng, { radius: 8, color: '#fff', weight: 3, fillColor: '#4fb3ff', fillOpacity: 1 }).addTo(m);
    });
    m.on('locationerror', (e: L.ErrorEvent) => {
      setLocating(false);
      setError(`Couldn't get your location: ${e.message}`);
    });
    if (spots.length) m.fitBounds(L.latLngBounds(spots.map((s) => [s.lat, s.lon])), { padding: [60, 60], maxZoom: 14 });
    else m.setView(MELBOURNE, 11);
    map.current = m;
    return () => {
      m.remove();
      map.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Redraw pins when spots or the selection change.
  useEffect(() => {
    const group = markers.current;
    if (!group) return;
    group.clearLayers();
    for (const s of spots) {
      const marker = L.marker([s.lat, s.lon], { icon: pinIcon(s, s.id === selectedId), keyboard: true, title: s.name });
      marker.on('click', (e) => {
        L.DomEvent.stopPropagation(e);
        setSelectedId(s.id);
      });
      group.addLayer(marker);
    }
  }, [spots, selectedId]);

  const selected = spots.find((s) => s.id === selectedId);

  return (
    <>
    <div className="map-wrap">
      <div ref={el} className="map" role="application" aria-label="Map of your fishing spots" />
      <div className="map-controls">
        <button className="map-btn" aria-label="Zoom in" onClick={() => map.current?.zoomIn()}>+</button>
        <button className="map-btn" aria-label="Zoom out" onClick={() => map.current?.zoomOut()}>−</button>
        <button
          className="map-btn"
          aria-label="Show my location"
          disabled={locating}
          onClick={() => {
            setError('');
            setLocating(true);
            map.current?.locate({ enableHighAccuracy: true, timeout: 15000 });
          }}
        >
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
            <circle cx="12" cy="12" r="4" />
            <path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
          </svg>
        </button>
      </div>
      {error && <p className="error map-error" role="alert">{error}</p>}
      {selected && (
        <div className="map-card card">
          <div className="spot-title">
            <SpotIcon type={selected.type} />
            <div>
              <h2>{selected.name}</h2>
              <div className="muted small">
                {selected.type[0].toUpperCase() + selected.type.slice(1)}
                {selected.targetSpecies.length > 0 && ` · ${selected.targetSpecies.join(', ')}`}
              </div>
            </div>
          </div>
          <div className="map-card-actions">
            <a className="btn primary" href={`#/spots/${selected.id}`}>Conditions &amp; bite times</a>
            <a className="btn" href={mapsUrl(selected)} target="_blank" rel="noreferrer">🗺️ Maps</a>
          </div>
        </div>
      )}
    </div>
    <p className="muted small map-hint">Tap a pin for details. Press and hold the map to add a spot there.</p>
    </>
  );
}
