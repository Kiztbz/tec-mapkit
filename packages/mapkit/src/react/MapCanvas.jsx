import React, { useEffect, useRef, useState } from 'react';
import { MapEngine } from '../engine.js';
import { DEFAULT_PALETTE } from '../palette.js';
import { describeMountError } from '../diagnostics.js';
import Directions from './Directions.jsx';
import InfoCard from './InfoCard.jsx';

/**
 * The campus map as a React component.
 *
 * Construction props (apiKey/center/zoom/palette) are read once on mount;
 * changing them later does not rebuild the map. `activeMarkerId`,
 * `zonesVisible` and the callbacks are live.
 *
 * The container fills its parent, so **the parent needs a height** — the most
 * common cause of a blank map, and one this component now reports on screen
 * rather than only in the console.
 *
 * @example
 * <div style={{ height: 480 }}>
 *   <MapCanvas apiKey={process.env.MAPKIT_KEY} directions />
 * </div>
 */
export default function MapCanvas({
  /** Licence key. Required — without a valid one the map renders nothing. */
  apiKey,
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
  palette = DEFAULT_PALETTE,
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
  /** Show the bundled trek trails. */
  trails = true,
  /** Show the bundled geofenced side-quests. */
  quests = true,
  /** Watch the device position so quests activate when someone walks into
   *  one. Off by default — it prompts for location permission. */
  watchQuests = false,
  /** Open a card when a listing, trail or quest is selected. */
  infoCard = true,
  /** Overrides the category-to-partner mapping behind the card's CTA. */
  partners,
  onTrailClick,
  onQuestEnter,
  onQuestLeave,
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
  /** A setup problem worth showing on screen — see describeMountError(). */
  const [diagnostic, setDiagnostic] = useState(null);
  /** What the info card is showing: a listing, a trail, or a quest. */
  const [selected, setSelected] = useState(null);
  /** Destination handed over from the card's "Directions" button. */
  const [directionsTarget, setDirectionsTarget] = useState(null);

  // Keep the latest callbacks reachable without re-subscribing each render.
  handlers.current = {
    onReady, onMarkerClick, onClusterClick, onZoneClick, onMove, onRegionChange, onError,
    onTrailClick, onQuestEnter, onQuestLeave,
  };

  useEffect(() => {
    if (!containerRef.current) return undefined;
    let disposed = false;

    const engine = new MapEngine({
      container: containerRef.current,
      apiKey,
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
      trails,
      quests,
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
      engine.on('marker:click', (m) => {
        setSelected({ ...m, kind: 'listing' });
        handlers.current.onMarkerClick?.(m);
      }),
      engine.on('trail:click', (t) => {
        setSelected({ ...t, kind: 'trail' });
        handlers.current.onTrailClick?.(t);
      }),
      engine.on('quest:enter', (q) => {
        // A quest activating takes the card over whatever was on it: it is
        // the one thing here the user didn't ask for and can't otherwise
        // discover, and it fires because they physically walked somewhere.
        setSelected({ ...q, kind: 'quest' });
        handlers.current.onQuestEnter?.(q);
      }),
      engine.on('quest:leave', q => handlers.current.onQuestLeave?.(q)),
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
        // A map that mounted into a zero-height element is working perfectly
        // and completely invisible — worth saying out loud, since the symptom
        // on its own points nowhere.
        if (engine.setupIssue) setDiagnostic(engine.setupIssue);
        handlers.current.onReady?.(engine);
      })
      .catch(err => {
        /*
         * Every way mounting can fail ends here, and every one of them
         * otherwise leaves a blank rectangle and no explanation. Rendering
         * the reason is the difference between a five-minute fix and a
         * support thread, so all of them get surfaced — not just licensing.
         */
        if (!disposed) setDiagnostic(describeMountError(err));
        handlers.current.onError?.(err);
      });

    return () => {
      disposed = true;
      offs.forEach(off => off());
      engine.destroy();
      engineRef.current = null;
      setReady(false);
      setDiagnostic(null);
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

  // Opt-in, because it prompts for location permission the moment it runs —
  // not something to trigger on every map that happens to have quests.
  useEffect(() => {
    if (!ready || !watchQuests) return undefined;
    const engine = engineRef.current;
    engine?.startQuests();
    return () => engine?.stopQuests();
  }, [ready, watchQuests]);

  return (
    <div
      className={className}
      style={{
        position: 'relative',
        width: '100%',
        height: '100%',
        // A "this container has no height" message rendered inside a
        // container with no height is invisible, which would make the one
        // diagnostic that most needs to be seen the only one that can't be.
        ...(diagnostic?.code === 'no-height' ? { minHeight: 200 } : null),
        ...style,
      }}
    >
      <div ref={containerRef} style={{ position: 'absolute', inset: 0 }} />
      {diagnostic && (
        <div className={`mk-locked${diagnostic.setup ? ' is-setup' : ''}`} role="alert">
          <div className="mk-locked-card">
            <div className="mk-locked-title">{diagnostic.title}</div>
            <p className="mk-locked-body">{diagnostic.detail}</p>
            {diagnostic.setup && (
              <p className="mk-locked-hint">Run <code>npx tec-mapkit doctor</code> to check your setup.</p>
            )}
          </div>
        </div>
      )}
      {infoCard && ready && selected && (
        <InfoCard
          item={selected}
          partners={partners}
          onClose={() => setSelected(null)}
          onDirections={(item) => {
            // A trail's "start" is its first vertex; a listing's is itself.
            const point = item.kind === 'trail'
              ? item.geometry?.coordinates?.[0]
              : (item.lngLat ?? [item.lng, item.lat]);
            if (!point) return;
            setDirectionsTarget({
              id: item.id ?? `card-${item.name}`,
              name: item.label ?? item.name,
              custom: true,
              lng: point[0],
              lat: point[1],
            });
            setSelected(null);
          }}
        />
      )}
      {/* Mounted only once the engine is ready — it reads the map's own
          locations and calls showRoute(), neither of which exists before. */}
      {directions && ready && (
        <Directions
          engine={engineRef.current}
          locations={engineRef.current?.getLocations() ?? []}
          destination={directionsTarget}
          onDestinationApplied={() => setDirectionsTarget(null)}
          onRouteChange={onRouteChange}
        />
      )}
      {children}
    </div>
  );
}
