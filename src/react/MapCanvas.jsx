import React, { useEffect, useRef, useState } from 'react';
import { MapEngine } from '../engine.js';

/**
 * React binding for {@link MapEngine}.
 *
 * Construction options (center/zoom/palette/basemap) are read once on mount —
 * changing them later does not rebuild the map. Data props (`markers`, `zones`,
 * `activeMarkerId`) are live and diffed on every render.
 *
 * A bare `<MapCanvas />` renders the bundled TEC campus basemap with its
 * zones. `markers` defaults to `[]`, so no pins appear until you pass some.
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
 *   markers={[]}
 *   onReady={engine => engineRef.current = engine}
 * />
 */
export default function MapCanvas({
  // construction (read once)
  // center/zoom/minZoom/maxZoom/maxBounds have no defaults here on purpose:
  // the engine fills them in from CAMPUS_VIEW when it resolves the bundled
  // fallback, and leaves them alone when you pass your own basemap.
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
  clustering = true,
  clusterRadius,
  clusterMaxZoom,
  categoryColors,
  categorySymbols,
  flyIn,
  interactive = true,
  dragRotate = false,
  /** Show the bundled campus zones when falling back to the campus basemap. */
  districts = true,

  // live data
  markers = [],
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
      categoryColors,
      categorySymbols,
      flyIn,
      interactive,
      dragRotate,
      districts,
      // Handed over at construction, not just through the effect below, so a
      // map that already has zones never flashes the sample districts first.
      zones,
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
    if (ready) engineRef.current?.setMarkers(markers);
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
      {children}
    </div>
  );
}
