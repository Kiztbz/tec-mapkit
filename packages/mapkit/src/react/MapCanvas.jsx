import React, { useEffect, useRef, useState } from 'react';
import { MapEngine } from '../engine.js';
import Directions from './Directions.jsx';

/**
 * React binding for {@link MapEngine}.
 *
 * Construction options (center/zoom/palette/basemap) are read once on mount —
 * changing them later does not rebuild the map. Data props (`markers`, `zones`,
 * `activeMarkerId`) are live and diffed on every render.
 *
 * A bare `<MapCanvas />` renders the bundled TEC campus basemap with its
 * zones and business listings. `markers` has no default — omit it and the
 * bundled businesses show up; pass `markers={[]}` explicitly to force an
 * empty map instead (same distinction `zones` already draws).
 *
 * The container fills its parent, so **the parent needs a height** — the most
 * common cause of a blank map. `<div style={{ height: '100vh' }}>` is enough.
 *
 * @example
 * // Zero config.
 * <div style={{ height: 480 }}><MapCanvas /></div>
 *
 * @example
 * <MapCanvas
 *   center={[77.962, 30.402]}
 *   zoom={14.5}
 *   basemap="/map.geojson"
 *   zones={zones}
 *   markers={ownMarkers}
 *   onReady={engine => engineRef.current = engine}
 * />
 */
export default function MapCanvas({
  // construction (read once)
  // center/zoom/minZoom/maxZoom/maxBounds/clustering have no defaults here on
  // purpose: the engine fills them in once it knows whether it's resolving
  // the bundled campus fallback (which wants clustering *off* when it's also
  // supplying businesses — see engine.js _resolveBasemap()) or a basemap you
  // supplied yourself (which wants clustering on, same as always).
  center,
  zoom,
  minZoom,
  maxZoom,
  maxBounds,
  palette = 'midnight',
  basemap,
  /** Attribution for `basemap`. Defaults to an OSM credit — pass `false`
   *  only if your basemap isn't OpenStreetMap-derived. */
  attribution,
  /** Glyph PBF URL for `text-field` layers (cluster-count numbers). Defaults
   *  to a free public font server; pass `false` only alongside `clustering={false}`. */
  glyphs,
  /** Full MapLibre style spec. Overrides `palette`/`basemap`.
   *  Named `mapStyle` so it never collides with the container's CSS `style`. */
  mapStyle,
  maplibregl,
  clustering,
  clusterRadius,
  clusterMaxZoom,
  /** Show the built-in directions panel: pick two of the map's own places (or
   *  drop a pin) and the route between them is drawn. */
  directions = false,
  /** Colour of the drawn route line and its endpoint dots. */
  routeColor,
  /** Fired with the route result whenever it changes, or `null` when cleared. */
  onRouteChange,
  categoryColors,
  categorySymbols,
  flyIn,
  interactive = true,
  dragRotate = false,
  /** Show the bundled campus zones when falling back to the campus basemap. */
  districts = true,
  /** Show the bundled campus businesses when falling back to the campus
   *  basemap. Ignored once `markers` is supplied. */
  businesses = true,

  // live data
  /** No default — omitting this entirely is what lets the bundled campus
   *  businesses show through. Pass `[]` to explicitly show none. */
  markers,
  zones,
  activeMarkerId = null,
  zonesVisible = true,
  /** GeoJSON with `highway`-tagged roads, for engine.route(). Same shape as `basemap`. */
  roadNetwork,

  // callbacks
  onReady,
  onMarkerClick,
  onClusterClick,
  onZoneClick,
  onMove,
  onRegionChange,
  onError,

  className,
  style,
  children,
}) {
  const containerRef = useRef(null);
  const engineRef = useRef(null);
  const handlers = useRef({});
  const [ready, setReady] = useState(false);

  // Keep the latest callbacks reachable without re-subscribing each render.
  handlers.current = {
    onReady, onMarkerClick, onClusterClick, onZoneClick, onMove, onRegionChange, onError,
  };

  useEffect(() => {
    if (!containerRef.current) return undefined;
    let disposed = false;

    const engine = new MapEngine({
      container: containerRef.current,
      maplibregl,
      style: mapStyle,
      palette,
      basemap,
      attribution,
      glyphs,
      center,
      zoom,
      minZoom,
      maxZoom,
      maxBounds,
      clustering,
      clusterRadius,
      clusterMaxZoom,
      routeColor,
      categoryColors,
      categorySymbols,
      flyIn,
      interactive,
      dragRotate,
      districts,
      businesses,
      // Handed over at construction, not just through the effect below, so a
      // map that already has zones/markers never flashes the bundled
      // districts/businesses first.
      zones,
      markers,
    });
    engineRef.current = engine;

    const offs = [
      engine.on('marker:click', m => handlers.current.onMarkerClick?.(m)),
      engine.on('cluster:click', c => handlers.current.onClusterClick?.(c)),
      engine.on('zone:click', z => handlers.current.onZoneClick?.(z)),
      engine.on('move', v => handlers.current.onMove?.(v)),
      engine.on('region:change', r => handlers.current.onRegionChange?.(r)),
      engine.on('error', e => handlers.current.onError?.(e)),
    ];

    engine.mount()
      .then(() => {
        if (disposed) return;
        setReady(true);
        handlers.current.onReady?.(engine);
      })
      .catch(err => handlers.current.onError?.(err));

    return () => {
      disposed = true;
      offs.forEach(off => off());
      engine.destroy();
      engineRef.current = null;
      setReady(false);
    };
    // Construction options are intentionally not reactive.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (ready && markers) engineRef.current?.setMarkers(markers);
  }, [ready, markers]);

  useEffect(() => {
    if (ready && zones) engineRef.current?.setZones(zones);
  }, [ready, zones]);

  useEffect(() => {
    if (ready) engineRef.current?.setActiveMarker(activeMarkerId);
  }, [ready, activeMarkerId]);

  useEffect(() => {
    if (ready) engineRef.current?.setZonesVisible(zonesVisible);
  }, [ready, zonesVisible]);

  useEffect(() => {
    if (ready && roadNetwork) engineRef.current?.setRoadNetwork(roadNetwork);
  }, [ready, roadNetwork]);

  return (
    <div className={className} style={{ position: 'relative', width: '100%', height: '100%', ...style }}>
      <div ref={containerRef} style={{ position: 'absolute', inset: 0 }} />
      {/* Mounted only once the engine is ready — it reads the map's own
          locations and calls showRoute(), neither of which exists before. */}
      {directions && ready && (
        <Directions
          engine={engineRef.current}
          locations={engineRef.current?.getLocations() ?? []}
          onRouteChange={onRouteChange}
        />
      )}
      {children}
    </div>
  );
}
