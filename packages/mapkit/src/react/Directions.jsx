import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { formatDistance, formatDuration } from '../units.js';
import { TRAVEL_MODE_SPEEDS_KMH } from '../routing.js';

/**
 * The navigation panel that ships with the map.
 *
 * Rendered by `<MapCanvas directions />`; not exported on its own, because it
 * is useless without the engine it drives and the shipped locations it offers
 * as endpoints.
 *
 * Endpoints can be set three ways, and all three are needed: pick a named
 * place (the common case), use the device's location ("from where I am", the
 * most common request of any map), or drop a pin for somewhere that isn't a
 * listed place.
 */

const MODES = [
  { id: 'walking', label: 'Walk', glyph: '⏷' },
  { id: 'cycling', label: 'Cycle', glyph: '⏵' },
  { id: 'driving', label: 'Drive', glyph: '⏴' },
];

const HERE_ID = '__here__';
const asPoint = (loc) => [loc.lng, loc.lat];

function EndpointField({ id, label, value, locations, picking, onSelect, onPick, onUseLocation, locating }) {
  return (
    <div className="mk-dir-field">
      <label className="mk-dir-label" htmlFor={id}>{label}</label>
      <div className="mk-dir-row">
        <select
          id={id}
          className="mk-dir-select"
          value={value && !value.custom ? String(value.id) : ''}
          onChange={(e) => {
            if (e.target.value === HERE_ID) return onUseLocation();
            const loc = locations.find(l => String(l.id) === e.target.value);
            if (loc) onSelect(loc);
          }}
        >
          <option value="" disabled>
            {value?.custom ? value.name : 'Choose a place…'}
          </option>
          <option value={HERE_ID}>{locating ? 'Locating…' : 'My location'}</option>
          <optgroup label="Places">
            {locations.filter(l => l.kind === 'business').map(l => (
              <option key={l.id} value={l.id}>{l.name}</option>
            ))}
          </optgroup>
          <optgroup label="Areas">
            {locations.filter(l => l.kind === 'district').map(l => (
              <option key={l.id} value={l.id}>{l.name}</option>
            ))}
          </optgroup>
        </select>
        <button
          type="button"
          className={`mk-dir-pick${picking ? ' is-active' : ''}`}
          onClick={onPick}
          aria-pressed={picking}
          title="Drop a pin on the map"
        >
          {picking ? 'Click map' : 'Pin'}
        </button>
      </div>
    </div>
  );
}

export default function Directions({
  engine,
  locations = [],
  destination,
  onDestinationApplied,
  onRouteChange,
}) {
  const [from, setFrom] = useState(null);
  const [to, setTo] = useState(null);
  const [mode, setMode] = useState('walking');
  const [picking, setPicking] = useState(null);   // 'from' | 'to' | null
  const [locating, setLocating] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [collapsed, setCollapsed] = useState(false);

  const sorted = useMemo(
    () => [...locations].sort((a, b) => a.name.localeCompare(b.name)),
    [locations],
  );

  /* Map-click endpoint picking. Bound only while actually picking, so an
   * ordinary click on a pin still opens its card. */
  useEffect(() => {
    if (!engine?.map || !picking) return undefined;
    const map = engine.map;

    // MapLibre only fires 'click' when the pointer barely moves, so a
    // drag-pan mid-pick silently swallows it — the same trap the admin tool
    // hit. Disabling pan while picking removes the ambiguity.
    map.dragPan.disable();
    const canvas = map.getCanvas();
    const previousCursor = canvas.style.cursor;
    canvas.style.cursor = 'crosshair';

    const onClick = (e) => {
      const point = {
        id: `pin-${picking}`,
        name: 'Dropped pin',
        custom: true,
        lng: Math.round(e.lngLat.lng * 1e6) / 1e6,
        lat: Math.round(e.lngLat.lat * 1e6) / 1e6,
      };
      (picking === 'from' ? setFrom : setTo)(point);
      setPicking(null);
    };
    map.on('click', onClick);

    return () => {
      map.off('click', onClick);
      map.dragPan.enable();
      canvas.style.cursor = previousCursor;
    };
  }, [engine, picking]);

  useEffect(() => {
    if (!picking) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') setPicking(null); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [picking]);

  /* "Directions" on an info card sets the destination here, and reopens the
   * panel if it was collapsed — otherwise the button would appear to do
   * nothing at all. */
  useEffect(() => {
    if (!destination) return;
    setTo(destination);
    setCollapsed(false);
    onDestinationApplied?.();
  }, [destination, onDestinationApplied]);

  const useMyLocation = useCallback((which) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setError('This device has no location service.');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setLocating(false);
        const here = {
          id: `here-${which}`, name: 'My location', custom: true,
          lng: coords.longitude, lat: coords.latitude,
        };
        (which === 'from' ? setFrom : setTo)(here);
        // Feed the same fix to the geofence check, so asking for directions
        // from where you're standing can also unlock a quest you're standing in.
        engine?.updatePosition([coords.longitude, coords.latitude], coords.accuracy);
      },
      (err) => { setLocating(false); setError(err.message || 'Could not get your location.'); },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 10000 },
    );
  }, [engine]);

  /* Recompute whenever either end or the mode changes. Drawing is the
   * engine's job; this owns the inputs and the readout. */
  useEffect(() => {
    if (!engine?.ready) return;
    if (!from || !to) {
      engine.clearRoute();
      setResult(null);
      setError(null);
      return;
    }
    try {
      const route = engine.showRoute(asPoint(from), asPoint(to));
      if (!route) {
        setResult(null);
        setError('No route between those two points.');
      } else {
        /*
         * The graph is weighted for driving, so its duration is a driving
         * duration. Rescaling by the mode's speed ratio keeps one graph and
         * one Dijkstra while still answering "how long on foot" — which is
         * the question actually being asked on a campus map.
         */
        const ratio = TRAVEL_MODE_SPEEDS_KMH.driving / (TRAVEL_MODE_SPEEDS_KMH[mode] ?? TRAVEL_MODE_SPEEDS_KMH.walking);
        setResult({ ...route, durationSeconds: route.durationSeconds * ratio });
        setError(null);
      }
      onRouteChange?.(route);
    } catch (err) {
      setResult(null);
      setError(err.message);
    }
  }, [engine, from, to, mode, onRouteChange]);

  const swap = () => { setFrom(to); setTo(from); };
  const clear = () => {
    setFrom(null); setTo(null); setPicking(null);
    setResult(null); setError(null);
    engine?.clearRoute();
    onRouteChange?.(null);
  };

  if (collapsed) {
    return (
      <button type="button" className="mk-dir-reopen" onClick={() => setCollapsed(false)}>
        Directions
      </button>
    );
  }

  return (
    <div className="mk-directions">
      <div className="mk-dir-head">
        <div className="mk-dir-modes" role="group" aria-label="Travel mode">
          {MODES.map(m => (
            <button
              key={m.id}
              type="button"
              className={`mk-dir-mode${mode === m.id ? ' is-active' : ''}`}
              onClick={() => setMode(m.id)}
              aria-pressed={mode === m.id}
            >
              {m.label}
            </button>
          ))}
        </div>
        <button type="button" className="mk-dir-collapse" onClick={() => setCollapsed(true)} aria-label="Hide directions">
          ×
        </button>
      </div>

      <div className="mk-dir-fields">
        <EndpointField
          id="mk-dir-from" label="From" value={from} locations={sorted}
          picking={picking === 'from'} locating={locating}
          onSelect={setFrom}
          onUseLocation={() => useMyLocation('from')}
          onPick={() => setPicking(p => (p === 'from' ? null : 'from'))}
        />
        <button type="button" className="mk-dir-swap" onClick={swap} disabled={!from && !to} title="Swap" aria-label="Swap start and destination">
          ⇅
        </button>
        <EndpointField
          id="mk-dir-to" label="To" value={to} locations={sorted}
          picking={picking === 'to'} locating={locating}
          onSelect={setTo}
          onUseLocation={() => useMyLocation('to')}
          onPick={() => setPicking(p => (p === 'to' ? null : 'to'))}
        />
      </div>

      <div className="mk-dir-foot">
        {result ? (
          <div className="mk-dir-readout">
            <b>{formatDuration(result.durationSeconds)}</b>
            <span className="mk-dir-sep">·</span>
            <span>{formatDistance(result.distanceMeters)}</span>
            <span className="mk-dir-sep">·</span>
            <span className="mk-dir-mode-name">{MODES.find(m => m.id === mode)?.label.toLowerCase()}</span>
          </div>
        ) : error ? (
          <div className="mk-dir-error">{error}</div>
        ) : (
          <div className="mk-dir-hint">Pick a start and a destination.</div>
        )}
        <button type="button" className="mk-dir-clear" onClick={clear} disabled={!from && !to}>Clear</button>
      </div>
    </div>
  );
}
