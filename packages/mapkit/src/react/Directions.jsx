import React, { useEffect, useMemo, useState } from 'react';
import { formatDistance, formatDuration } from '../units.js';

/**
 * The directions panel that ships with the map.
 *
 * Rendered by `<MapCanvas directions />`; not exported on its own, because it
 * is useless without the engine it drives and the shipped locations it offers
 * as endpoints.
 *
 * Two ways to set an endpoint, because neither covers everything on its own:
 * pick one of the shipped locations by name, or click the map for somewhere
 * that isn't a listed place ("route me to this corner"). The map-click mode is
 * what the `picking` state drives.
 */

const asPoint = (loc) => [loc.lng, loc.lat];

/** A dropdown of shipped locations plus a "click the map" escape hatch. */
function EndpointField({ label, value, locations, picking, onPick, onSelect, onStartPicking }) {
  return (
    <div className="mk-dir-field">
      <label className="mk-dir-label" htmlFor={`mk-dir-${label}`}>{label}</label>
      <div className="mk-dir-row">
        <select
          id={`mk-dir-${label}`}
          className="mk-dir-select"
          value={value?.id ?? ''}
          onChange={(e) => {
            const loc = locations.find(l => String(l.id) === e.target.value);
            if (loc) onSelect(loc);
          }}
        >
          <option value="" disabled>
            {value?.custom ? value.name : 'Choose a place…'}
          </option>
          {locations.map(l => (
            <option key={l.id} value={l.id}>{l.name}</option>
          ))}
        </select>
        <button
          type="button"
          className={`mk-dir-pick${picking ? ' is-active' : ''}`}
          onClick={onStartPicking}
          aria-pressed={picking}
          title="Pick this point on the map"
        >
          {picking ? 'Click map' : 'Pin'}
        </button>
      </div>
    </div>
  );
}

export default function Directions({ engine, locations = [], onRouteChange }) {
  const [from, setFrom] = useState(null);
  const [to, setTo] = useState(null);
  const [picking, setPicking] = useState(null);   // 'from' | 'to' | null
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);

  const sorted = useMemo(
    () => [...locations].sort((a, b) => a.name.localeCompare(b.name)),
    [locations],
  );

  /* Map-click endpoint picking. Only bound while actually picking, so an
   * ordinary click on a pin still does what it normally does. */
  useEffect(() => {
    if (!engine?.map || !picking) return undefined;
    const map = engine.map;

    // Same reasoning as the admin tool: MapLibre only fires 'click' when the
    // pointer barely moves, so a drag-pan mid-pick silently swallows it.
    map.dragPan.disable();
    const canvas = map.getCanvas();
    const prevCursor = canvas.style.cursor;
    canvas.style.cursor = 'crosshair';

    const onClick = (e) => {
      const point = {
        id: `custom-${picking}`,
        name: `Pinned point`,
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
      canvas.style.cursor = prevCursor;
    };
  }, [engine, picking]);

  // Escape backs out of picking without having to find the button again.
  useEffect(() => {
    if (!picking) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') setPicking(null); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [picking]);

  /* Recompute whenever both ends are set. Drawing is the engine's job; this
   * only owns the inputs and the readout. */
  useEffect(() => {
    if (!engine?.ready) return;
    if (!from || !to) {
      engine.clearRoute();
      setResult(null);
      setError(null);
      return;
    }
    try {
      const r = engine.showRoute(asPoint(from), asPoint(to));
      setResult(r);
      setError(r ? null : 'No route found between those points.');
      onRouteChange?.(r);
    } catch (err) {
      setResult(null);
      setError(err.message);
    }
  }, [engine, from, to, onRouteChange]);

  const swap = () => { setFrom(to); setTo(from); };
  const clear = () => {
    setFrom(null); setTo(null); setPicking(null);
    setResult(null); setError(null);
    engine?.clearRoute();
    onRouteChange?.(null);
  };

  return (
    <div className="mk-directions">
      <div className="mk-dir-fields">
        <EndpointField
          label="From" value={from} locations={sorted}
          picking={picking === 'from'}
          onSelect={setFrom}
          onStartPicking={() => setPicking(p => (p === 'from' ? null : 'from'))}
        />
        <EndpointField
          label="To" value={to} locations={sorted}
          picking={picking === 'to'}
          onSelect={setTo}
          onStartPicking={() => setPicking(p => (p === 'to' ? null : 'to'))}
        />
      </div>

      <div className="mk-dir-actions">
        <button type="button" onClick={swap} disabled={!from && !to}>Swap</button>
        <button type="button" onClick={clear} disabled={!from && !to}>Clear</button>
        {result && (
          <span className="mk-dir-readout">
            <b>{formatDistance(result.distanceMeters)}</b>
            <span className="mk-dir-sep">·</span>
            <b>{formatDuration(result.durationSeconds)}</b>
          </span>
        )}
        {error && <span className="mk-dir-error">{error}</span>}
      </div>
    </div>
  );
}
