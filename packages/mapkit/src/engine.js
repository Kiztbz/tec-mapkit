import { createMapStyle } from './style.js';
import { DEFAULT_PALETTE } from './palette.js';
import { ensureBaseStyles } from './css.js';
import { featureAtPoint, haversineDistance } from './geo.js';
import {
  createPinImage,
  categoryColor,
  categorySymbol,
  markersToFeatureCollection,
  EMPTY_FC,
} from './markers.js';
import { buildRoadGraph, findRoute, estimateTravel } from './routing.js';
import { verifyLicense } from './license.js';

const SRC_MARKERS = 'mapkit-markers';
const SRC_ZONES = 'mapkit-zones';
const SRC_ROUTE = 'mapkit-route';
const SRC_TRAILS = 'mapkit-trails';
const SRC_QUESTS = 'mapkit-quests';
const L = {
  clusters: 'mapkit-clusters',
  clusterCount: 'mapkit-cluster-count',
  pinGlow: 'mapkit-pin-glow',
  pinIcon: 'mapkit-pin-icon',
  pinActive: 'mapkit-pin-active',
  zoneFill: 'mapkit-zone-fill',
  zoneLine: 'mapkit-zone-line',
  routeCasing: 'mapkit-route-casing',
  routeLine: 'mapkit-route-line',
  routeEndpoints: 'mapkit-route-endpoints',
  trailCasing: 'mapkit-trail-casing',
  trailLine: 'mapkit-trail-line',
  questArea: 'mapkit-quest-area',
  questRing: 'mapkit-quest-ring',
  questDot: 'mapkit-quest-dot',
};

const EVENTS = [
  'ready', 'move', 'marker:click', 'cluster:click',
  'zone:click', 'zone:enter', 'region:change', 'locate', 'error',
  'route:change', 'trail:click', 'quest:enter', 'quest:leave',
];

/**
 * Framework-agnostic map engine.
 *
 * Owns a MapLibre instance and exposes a small imperative surface. It never
 * fetches product data itself: markers and zones arrive through
 * `setMarkers()` and `setZones()` (or the `markers`/`zones` constructor
 * options) — calling either at all, even with `[]`, is what opts a map out
 * of the bundled campus fallback described below for that layer.
 *
 * With no `basemap` and no `style` it falls back to the bundled TEC campus
 * basemap, its zones and its business listings, so a map with nothing
 * configured still renders something real — not just a basemap, but pins you
 * can click. Pass a `basemap` (or `basemap: false`) and that fallback is
 * never loaded — see `_resolveBasemap()`. `districts: false` / `businesses:
 * false` keep the basemap but drop just that one bundled layer.
 *
 * @example
 * // Zero config: the bundled campus map, its zones, and its businesses.
 * await new MapEngine({ container }).mount();
 *
 * @example
 * const engine = new MapEngine({ container, basemap: '/city.geojson', center: [77.96, 30.40] });
 * await engine.mount();
 * engine.on('marker:click', m => console.log(m.id));
 * engine.setMarkers([{ id: 'a', lng: 77.9, lat: 30.4, label: 'Gate' }]);
 */
export class MapEngine {
  constructor(options = {}) {
    const {
      container,
      apiKey,
      maplibregl,
      style,
      palette = DEFAULT_PALETTE,
      basemap,
      attribution,
      glyphs,
      center,
      zoom,
      minZoom,
      maxZoom,
      maxBounds,
      interactive = true,
      dragRotate = false,
      clustering,
      clusterRadius = 60,
      clusterMaxZoom = 14,
      routeColor = '#CFE3E8',
      trails = true,
      quests = true,
      pinSize = 28,
      categoryColors = {},
      categorySymbols = {},
      flyIn = null,
      zones,
      districts = true,
      markers,
      businesses = true,
    } = options;

    /*
     * `center`/`zoom`/`minZoom`/`maxZoom`/`maxBounds`/`clustering` stay
     * undefined here rather than taking a fixed default: what "unset" should
     * mean depends on which basemap is in play, and that isn't known until
     * mount() has resolved it. The bundled campus fallback wants its own
     * framing (and, when it's supplying businesses too, no clustering — see
     * _resolveBasemap()); an arbitrary street extract just wants zoom 12, no
     * bounds clamp, and clustering on.
     */
    this.options = {
      container, apiKey, style, palette, basemap, attribution, glyphs, center, zoom, minZoom, maxZoom,
      maxBounds, interactive, dragRotate, clustering, clusterRadius,
      clusterMaxZoom, routeColor, trails, quests, pinSize, categoryColors, categorySymbols,
      flyIn, districts, businesses,
    };

    // Only the explicitly-passed module is captured here. Looking at
    // `window.maplibregl` is left to _resolveMapLibre(), so every path that
    // can supply MapLibre goes through the same validation — and so a CDN
    // script tag that lands between construction and mount() is still seen.
    this._gl = maplibregl ?? null;
    this.map = null;
    this.ready = false;
    /** True once mount() has fallen back to the bundled campus basemap. */
    this.usingBundledCampus = false;

    this._listeners = new Map(EVENTS.map(e => [e, new Set()]));
    this._markers = [];
    this._markersSet = false;
    this._zoneFeatures = [];
    this._zonesSet = false;
    this._region = null;
    this._activeId = null;
    this._roadNetworkGeoJson = options.roadNetwork || null;
    this._roadGraph = null;
    this._route = null;
    this._trails = { type: 'FeatureCollection', features: [] };
    this._quests = [];
    /** Ids of quests the device is currently standing inside. */
    this._activeQuests = new Set();
    this._questWatchId = null;
    this._registeredIcons = new Set();
    this._userMarker = null;
    this._geoWatchId = null;
    this._destroyed = false;
    /** Claims from the verified key, or null until mount() checks it. */
    this.license = null;

    if (zones) this.setZones(zones);
    if (markers) this.setMarkers(markers);
  }

  /* ── events ─────────────────────────────────────────── */

  /** Subscribe. Returns an unsubscribe function. */
  on(event, handler) {
    const set = this._listeners.get(event);
    if (!set) throw new Error(`[mapkit] unknown event "${event}". Known: ${EVENTS.join(', ')}`);
    set.add(handler);
    return () => set.delete(handler);
  }

  off(event, handler) {
    this._listeners.get(event)?.delete(handler);
  }

  _emit(event, payload) {
    this._listeners.get(event)?.forEach(fn => {
      try { fn(payload); } catch (err) { console.error(`[mapkit] ${event} handler failed`, err); }
    });
  }

  /* ── lifecycle ──────────────────────────────────────── */

  /**
   * Locate MapLibre: the `maplibregl` option, then `window.maplibregl` (how a
   * CDN `<script>` tag exposes it), then the peer dependency itself.
   *
   * The last step is what lets `npm install tec-mapkit maplibre-gl` be the
   * whole setup. It's a dynamic import so bundlers emit it as a side chunk and
   * so the failure — when maplibre-gl genuinely isn't installed — arrives as a
   * catchable error with a fix in it, not a hard module-resolution crash at
   * import time.
   */
  async _resolveMapLibre() {
    if (this._gl) return this._gl;

    const fromGlobal = () =>
      (typeof window !== 'undefined' && typeof window.maplibregl?.Map === 'function'
        ? window.maplibregl
        : null);

    const preloaded = fromGlobal();
    if (preloaded) {
      this._gl = preloaded;
      return this._gl;
    }

    let mod;
    try {
      mod = await import('maplibre-gl');
    } catch (cause) {
      throw new Error(
        '[mapkit] maplibre-gl not found. Run `npm install maplibre-gl`, or pass ' +
        'the module as the `maplibregl` option if you load it some other way.',
        { cause },
      );
    }

    /*
     * Where the `Map` constructor ends up depends on how the consumer's
     * toolchain served maplibre-gl, and all three of these happen in practice.
     * It publishes one UMD file with no `exports` map and no `module` field,
     * so: Node's CJS interop hangs the real namespace off `default`; a bundler
     * that pre-bundles it hands back a proper namespace; and one that serves
     * that UMD raw as ESM yields an *empty* namespace, having only assigned
     * `window.maplibregl` while evaluating. Probing beats assuming — guessing
     * wrong surfaces later as a bare "Map is not a constructor".
     */
    this._gl = [mod?.default, mod, fromGlobal()]
      .find(candidate => typeof candidate?.Map === 'function') ?? null;

    if (!this._gl) {
      throw new Error(
        '[mapkit] maplibre-gl was imported but exposed no `Map` constructor. ' +
        'Pass the module explicitly as the `maplibregl` option.',
      );
    }
    return this._gl;
  }

  /**
   * Decide what the map is drawing before it is built.
   *
   * Nothing configured means the bundled TEC campus basemap, its zones, and
   * its business listings — a fresh install renders the real map instead of
   * an empty rectangle. `basemap: false` is the way to ask for a genuinely
   * blank canvas, and any explicit `basemap` or `style` skips the import
   * entirely, so the geometry is only ever fetched by maps that use it.
   */
  async _resolveBasemap() {
    const o = this.options;
    const wantsCampus = !o.style && o.basemap === undefined;

    if (wantsCampus) {
      try {
        const mod = await import('./campus.js');
        // Under CJS the namespace can arrive wrapped in `default`, depending on
        // how the loader detected the module's named exports.
        const campus = mod.campusBasemap ? mod : (mod.default ?? mod);
        o.basemap = campus.campusBasemap;
        if (o.center == null) o.center = campus.CAMPUS_VIEW.center;
        if (o.zoom == null) o.zoom = campus.CAMPUS_VIEW.zoom;
        if (o.minZoom == null) o.minZoom = campus.CAMPUS_VIEW.minZoom;
        if (o.maxZoom == null) o.maxZoom = campus.CAMPUS_VIEW.maxZoom;
        if (o.maxBounds == null) o.maxBounds = campus.CAMPUS_VIEW.maxBounds;
        /*
         * The campus basemap is also a routable road network — it carries
         * `highway` and `oneway` — so wiring it up here is what makes
         * showRoute() work with no setup at all. Without this, directions on
         * the shipped map would require the caller to hand back the very
         * geometry the engine just loaded for itself.
         */
        if (!this._roadNetworkGeoJson) this._roadNetworkGeoJson = campus.campusBasemap;
        if (o.trails) this._trails = campus.campusTrails;
        if (o.quests) this._quests = campus.campusQuests;
        if (o.districts && !this._zonesSet) this.setZones(campus.campusDistricts);
        if (o.businesses && !this._markersSet) {
          /*
           * Clustering's minzoom for individual pins is clusterMaxZoom (14
           * by default) — below that, points render *only* as cluster
           * circles, clustered or not. The bundled campus's own default
           * zoom is 11.5 (CAMPUS_VIEW), well under that: with clustering
           * left on, every auto-populated business would be invisible on
           * first paint, for a curated handful of pins that never needed
           * clustering in the first place. Only kicks in when the caller
           * hasn't set `clustering` themselves.
           */
          if (o.clustering == null) o.clustering = false;
          this.setMarkers(campus.campusBusinesses);
        }
        this.usingBundledCampus = true;
      } catch (cause) {
        // Carry on with a blank basemap — but say so, because a blank map with
        // no explanation is exactly the confusion this fallback exists to end.
        this._emit('error', new Error(
          '[mapkit] could not load the bundled campus basemap. Pass an explicit ' +
          '`basemap`, or `basemap: false` for a deliberately blank map.',
          { cause },
        ));
      }
    }

    if (o.center == null) o.center = [0, 0];
    if (o.zoom == null) o.zoom = 12;
    // Every other path — a blank map, an explicit basemap, or the bundled
    // fallback with businesses turned off — gets the ordinary default.
    if (o.clustering == null) o.clustering = true;
  }

  /** Create the MapLibre instance and install layers. Resolves once styled. */
  async mount() {
    const o = this.options;
    if (!o.container) {
      const err = new Error('[mapkit] `container` is required.');
      this._emit('error', err);
      throw err;
    }

    /*
     * The licence check runs first, before MapLibre is resolved and before
     * _resolveBasemap() imports the campus chunk. An unlicensed integration
     * therefore does no work and — more to the point — never downloads the
     * map data: the dynamic import that pulls in the geometry sits behind
     * this line. There is no degraded mode to fall through to.
     */
    try {
      this.license = await verifyLicense(o.apiKey);
    } catch (err) {
      this._emit('error', err);
      throw err;
    }

    try {
      await this._resolveMapLibre();
    } catch (err) {
      this._emit('error', err);
      throw err;
    }

    await this._resolveBasemap();

    // destroy() may have been called while those awaits were outstanding —
    // React strict mode does exactly this on every mount.
    if (this._destroyed) return this;

    ensureBaseStyles();
    /** Set when the container has no height — surfaced by the React binding. */
    this.setupIssue = warnIfCollapsed(o.container);

    const style = o.style || createMapStyle({ palette: o.palette, basemap: o.basemap, attribution: o.attribution, glyphs: o.glyphs });

    this.map = new this._gl.Map({
      container: o.container,
      style,
      center: o.center,
      zoom: o.zoom,
      minZoom: o.minZoom,
      maxZoom: o.maxZoom,
      maxBounds: o.maxBounds,
      interactive: o.interactive,
      // Compact control that reads attribution off the style's own sources
      // (see style.js OSM_ATTRIBUTION) — not a separate toggle to remember.
      attributionControl: { compact: true },
      dragRotate: o.dragRotate,
      pitchWithRotate: o.dragRotate,
      touchPitch: o.dragRotate,
      scrollZoom: { around: 'center' },
    });

    // Without this, a MapLibre-internal failure (an invalid layer, a source
    // that fails to load) is invisible — no console output, no rejected
    // promise, `onError` never called. `mount()`'s own promise only resolves
    // on 'load', so a style/layer error before then just hangs forever with
    // no signal. Surfacing it here is what makes that debuggable instead.
    this.map.on('error', (e) => this._emit('error', e?.error ?? e));

    return new Promise((resolve) => {
      this.map.on('load', () => {
        this._installLayers();
        this.ready = true;

        // Re-apply anything set before the style finished loading.
        this._syncTrails();
        this._syncQuests();
        if (this._markers.length) this.setMarkers(this._markers);
        if (this._zoneFeatures.length) {
          this._zoneSource()?.setData({ type: 'FeatureCollection', features: this._zoneFeatures });
        }

        if (o.flyIn) {
          const { delay = 400, ...fly } = o.flyIn;
          setTimeout(() => this.map?.flyTo({
            center: o.center,
            duration: 3200,
            easing: t => 1 - Math.pow(1 - t, 5),
            ...fly,
          }), delay);
        }

        this._emit('ready', this);
        resolve(this);
      });

      this.map.on('move', () => {
        const c = this.map.getCenter();
        const view = { lng: c.lng, lat: c.lat, zoom: this.map.getZoom() };
        this._emit('move', view);

        const hit = featureAtPoint([c.lng, c.lat], this._zoneFeatures);
        const name = hit?.properties?.name ?? null;
        if (name !== this._region) {
          this._region = name;
          this._emit('region:change', hit ? { name, feature: hit } : null);
        }
      });
    });
  }

  /** Tear down listeners, geolocation watch and the MapLibre instance. */
  destroy() {
    this._destroyed = true;
    this.stopLocate();
    this.stopQuests();
    this._userMarker?.remove();
    this._userMarker = null;
    this.map?.remove();
    this.map = null;
    this.ready = false;
    this._registeredIcons.clear();
    this._listeners.forEach(set => set.clear());
  }

  /* ── layers ─────────────────────────────────────────── */

  _markerSource() { return this.map?.getSource(SRC_MARKERS); }
  _zoneSource() { return this.map?.getSource(SRC_ZONES); }

  _installLayers() {
    const map = this.map;
    const o = this.options;

    /* Zones sit beneath markers. */
    map.addSource(SRC_ZONES, { type: 'geojson', data: EMPTY_FC, generateId: true });
    map.addLayer({
      id: L.zoneFill, type: 'fill', source: SRC_ZONES,
      paint: {
        'fill-color': ['coalesce', ['get', 'color'], '#666'],
        'fill-opacity': ['case', ['boolean', ['feature-state', 'hover'], false], 0.65, 0.45],
      },
    });
    map.addLayer({
      id: L.zoneLine, type: 'line', source: SRC_ZONES,
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': ['coalesce', ['get', 'accent'], ['coalesce', ['get', 'color'], '#888']],
        'line-width': ['case', ['boolean', ['feature-state', 'hover'], false], 3, 1.8],
        'line-opacity': 0.85,
      },
    });

    /*
     * Quest areas sit lowest of the overlays — they're context, not content,
     * and a filled circle over a trail would bury it.
     */
    map.addSource(SRC_QUESTS, { type: 'geojson', data: EMPTY_FC });
    map.addLayer({
      id: L.questArea, type: 'circle', source: SRC_QUESTS,
      paint: {
        /*
         * The radius is in metres but circle-radius is in pixels, so it has
         * to be converted per zoom — otherwise the circle is drawn at a size
         * unrelated to the ground it covers, which is badly misleading for a
         * feature whose whole point is "am I inside it or not".
         *
         * Web Mercator resolution: 156543.03 * cos(lat) / 2^zoom metres per
         * pixel. At the campus's latitude (~30.4°, cos ≈ 0.8625) that's
         * 32.96 m/px at z12 and 0.1288 m/px at z20. Pixels = metres ÷ that.
         * Interpolated with base 2 because the value doubles every zoom
         * level, which is exactly what an exponential-2 curve encodes.
         */
        'circle-radius': [
          'interpolate', ['exponential', 2], ['zoom'],
          12, ['/', ['get', 'radius'], 32.96],
          20, ['/', ['get', 'radius'], 0.1288],
        ],
        'circle-color': ['case', ['boolean', ['get', 'active'], false], '#E8C979', '#C77DC4'],
        'circle-opacity': ['case', ['boolean', ['get', 'active'], false], 0.22, 0.10],
        'circle-stroke-width': 1.5,
        'circle-stroke-color': ['case', ['boolean', ['get', 'active'], false], '#E8C979', '#C77DC4'],
        'circle-stroke-opacity': 0.55,
      },
    });
    map.addLayer({
      id: L.questDot, type: 'circle', source: SRC_QUESTS,
      paint: {
        'circle-radius': ['interpolate', ['linear'], ['zoom'], 12, 3, 18, 6],
        'circle-color': ['case', ['boolean', ['get', 'active'], false], '#E8C979', '#C77DC4'],
        'circle-stroke-width': 1.5,
        'circle-stroke-color': 'rgba(255,255,255,0.85)',
      },
    });

    /* Trails above the quest areas, below the route being navigated. */
    map.addSource(SRC_TRAILS, { type: 'geojson', data: EMPTY_FC });
    map.addLayer({
      id: L.trailCasing, type: 'line', source: SRC_TRAILS,
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': '#050F10',
        'line-width': ['interpolate', ['linear'], ['zoom'], 12, 4, 18, 11],
        'line-opacity': 0.8,
      },
    });
    map.addLayer({
      id: L.trailLine, type: 'line', source: SRC_TRAILS,
      layout: { 'line-cap': 'butt', 'line-join': 'round' },
      paint: {
        'line-color': ['coalesce', ['get', 'color'], '#8FBF6A'],
        'line-width': ['interpolate', ['linear'], ['zoom'], 12, 2, 18, 5],
        // Dashed so a trail never reads as a road — it's a walking route over
        // terrain, and the basemap's own lines are solid.
        'line-dasharray': [2, 1.4],
      },
    });

    /*
     * Route sits above the zones it crosses but below the markers, so a pin
     * at either end of a route stays visible and clickable rather than being
     * painted over by the line that leads to it.
     */
    map.addSource(SRC_ROUTE, { type: 'geojson', data: EMPTY_FC });
    map.addLayer({
      id: L.routeCasing, type: 'line', source: SRC_ROUTE,
      filter: ['==', ['geometry-type'], 'LineString'],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': '#04100F',
        'line-width': ['interpolate', ['linear'], ['zoom'], 12, 6, 18, 16],
        'line-opacity': 0.9,
      },
    });
    map.addLayer({
      id: L.routeLine, type: 'line', source: SRC_ROUTE,
      filter: ['==', ['geometry-type'], 'LineString'],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': o.routeColor,
        'line-width': ['interpolate', ['linear'], ['zoom'], 12, 3, 18, 9],
      },
    });
    map.addLayer({
      id: L.routeEndpoints, type: 'circle', source: SRC_ROUTE,
      filter: ['==', ['geometry-type'], 'Point'],
      paint: {
        'circle-radius': ['interpolate', ['linear'], ['zoom'], 12, 4, 18, 8],
        'circle-color': ['case', ['==', ['get', 'role'], 'from'], '#FFFFFF', o.routeColor],
        'circle-stroke-width': 2.5,
        'circle-stroke-color': o.routeColor,
      },
    });

    map.addImage('mapkit-pin-fallback', createPinImage('#9aa0a6', '?', o.pinSize), { pixelRatio: 1 });

    /* Marker source starts empty — nothing renders until setMarkers(). */
    map.addSource(SRC_MARKERS, {
      type: 'geojson',
      data: EMPTY_FC,
      cluster: o.clustering,
      clusterMaxZoom: o.clusterMaxZoom,
      clusterRadius: o.clusterRadius,
      generateId: true,
    });

    const breakZoom = o.clusterMaxZoom;

    if (o.clustering) {
      map.addLayer({
        id: L.clusters, type: 'circle', source: SRC_MARKERS,
        maxzoom: breakZoom + 0.5,
        filter: ['has', 'point_count'],
        paint: {
          'circle-color': ['step', ['get', 'point_count'],
            '#8FBF6A', 10, '#E8C979', 30, '#D89A5C', 100, '#C77DC4'],
          'circle-radius': ['step', ['get', 'point_count'], 8, 10, 11, 30, 13, 100, 14],
          'circle-stroke-width': 1.5,
          'circle-stroke-color': 'rgba(255,255,255,0.8)',
          'circle-opacity': 0.9,
        },
      });
      map.addLayer({
        id: L.clusterCount, type: 'symbol', source: SRC_MARKERS,
        maxzoom: breakZoom + 0.5,
        filter: ['has', 'point_count'],
        layout: {
          'text-field': '{point_count}',
          'text-font': ['Open Sans Bold', 'Arial Unicode MS Bold'],
          'text-size': 10,
          'text-allow-overlap': true,
        },
        paint: {
          'text-color': '#fff',
          'text-halo-color': 'rgba(0,0,0,0.6)',
          'text-halo-width': 1,
        },
      });
    }

    const soloFilter = o.clustering ? ['!', ['has', 'point_count']] : ['all'];
    const soloMin = o.clustering ? breakZoom : 0;

    map.addLayer({
      id: L.pinGlow, type: 'circle', source: SRC_MARKERS,
      minzoom: soloMin, filter: soloFilter,
      paint: {
        'circle-radius': ['interpolate', ['linear'], ['zoom'], 14, 9, 18, 18],
        'circle-color': ['get', 'color'],
        'circle-opacity': 0,
        'circle-stroke-width': ['interpolate', ['linear'], ['zoom'], 14, 2, 18, 4],
        'circle-stroke-color': ['get', 'color'],
        'circle-stroke-opacity': ['interpolate', ['linear'], ['zoom'], 14, 0, 15, 0.28, 17, 0.42],
        'circle-blur': 1.2,
      },
    });

    map.addLayer({
      id: L.pinActive, type: 'circle', source: SRC_MARKERS,
      minzoom: soloMin,
      filter: ['boolean', false],
      paint: {
        'circle-radius': ['interpolate', ['linear'], ['zoom'], 14, 13, 18, 22],
        'circle-color': ['get', 'color'],
        'circle-opacity': 0.28,
        'circle-stroke-width': 2.5,
        'circle-stroke-color': ['get', 'color'],
        'circle-stroke-opacity': 0.9,
        'circle-blur': 0.5,
      },
    });

    map.addLayer({
      id: L.pinIcon, type: 'symbol', source: SRC_MARKERS,
      minzoom: soloMin, filter: soloFilter,
      layout: {
        'icon-image': ['coalesce',
          ['image', ['concat', 'mapkit-pin-', ['get', 'category']]],
          ['image', 'mapkit-pin-fallback']],
        'icon-size': ['interpolate', ['linear'], ['zoom'], 14, 0.5, 15.5, 0.9, 18, 1.2],
        'icon-allow-overlap': true,
        'icon-ignore-placement': true,
        'symbol-sort-key': ['*', -1, ['coalesce', ['get', 'weight'], 0]],
      },
      paint: {
        'icon-opacity': o.clustering
          ? ['interpolate', ['linear'], ['zoom'], 14, 0, 15, 1]
          : 1,
      },
    });

    this._wireInteractions();
  }

  _wireInteractions() {
    const map = this.map;
    const pointer = (layer) => {
      map.on('mouseenter', layer, () => { map.getCanvas().style.cursor = 'pointer'; });
      map.on('mouseleave', layer, () => { map.getCanvas().style.cursor = ''; });
    };

    map.on('click', L.pinIcon, (e) => {
      const p = e.features[0].properties;
      let meta = {};
      try { meta = JSON.parse(p.meta || '{}'); } catch { /* keep {} */ }
      this._emit('marker:click', {
        id: p.mid,
        label: p.label,
        category: p.category,
        color: p.color,
        lngLat: e.features[0].geometry.coordinates,
        meta,
      });
    });
    pointer(L.pinIcon);

    if (this.options.clustering) {
      map.on('click', L.clusters, (e) => {
        const clusterId = e.features[0].properties.cluster_id;
        const coords = e.features[0].geometry.coordinates;
        this._emit('cluster:click', { count: e.features[0].properties.point_count, lngLat: coords });
        this._markerSource()?.getClusterExpansionZoom(clusterId, (err, zoom) => {
          if (!err) map.easeTo({ center: coords, zoom, duration: 500 });
        });
      });
      pointer(L.clusters);
    }

    let hovered = null;
    map.on('mousemove', L.zoneFill, (e) => {
      if (!e.features.length) return;
      if (hovered !== null) map.setFeatureState({ source: SRC_ZONES, id: hovered }, { hover: false });
      hovered = e.features[0].id;
      map.setFeatureState({ source: SRC_ZONES, id: hovered }, { hover: true });
      map.getCanvas().style.cursor = 'pointer';
      this._emit('zone:enter', e.features[0].properties);
    });
    map.on('mouseleave', L.zoneFill, () => {
      if (hovered !== null) map.setFeatureState({ source: SRC_ZONES, id: hovered }, { hover: false });
      hovered = null;
      map.getCanvas().style.cursor = '';
    });
    map.on('click', L.zoneFill, (e) => {
      if (e.features.length) this._emit('zone:click', e.features[0].properties);
    });

    map.on('click', L.trailLine, (e) => {
      if (!e.features.length) return;
      // Stops the click also reaching the zone underneath — a trail crosses
      // districts by nature, so without this every trail click would open a
      // district card on top of the trail card.
      e.preventDefault?.();
      this._emit('trail:click', e.features[0].properties);
    });
    pointer(L.trailLine);
  }

  /* ── data ───────────────────────────────────────────── */

  /**
   * Replace the rendered markers. Pass `[]` (the default) to render none.
   *
   * Calling this at all — including with `[]` — opts the map out of the
   * campus businesses the bundled fallback would otherwise supply.
   * @param {Array<{id?:string,lng:number,lat:number,label?:string,category?:string,color?:string}>} markers
   */
  setMarkers(markers = []) {
    this._markers = markers;
    this._markersSet = true;
    if (!this.ready) return this;

    const { categoryColors, categorySymbols, pinSize } = this.options;

    /* Register an icon per unseen category before the layer asks for it. */
    for (const m of markers) {
      const cat = m.category || 'default';
      const imgId = `mapkit-pin-${cat}`;
      if (this._registeredIcons.has(imgId) || this.map.hasImage(imgId)) continue;
      this.map.addImage(
        imgId,
        createPinImage(
          m.color || categoryColor(cat, categoryColors),
          categorySymbol(cat, categorySymbols),
          pinSize,
        ),
        { pixelRatio: 1 },
      );
      this._registeredIcons.add(imgId);
    }

    this._markerSource()?.setData(
      markersToFeatureCollection(markers, { colors: categoryColors }),
    );
    return this;
  }

  /** Remove every rendered marker. */
  clearMarkers() { return this.setMarkers([]); }

  /** Highlight one marker by id, or pass `null` to clear. */
  setActiveMarker(id) {
    this._activeId = id;
    if (this.ready && this.map.getLayer(L.pinActive)) {
      this.map.setFilter(L.pinActive,
        id == null ? ['boolean', false] : ['==', ['get', 'mid'], String(id)]);
    }
    return this;
  }

  /**
   * Set zone polygons from a FeatureCollection or bare feature array.
   *
   * Calling this at all — including with `[]` — opts the map out of the
   * campus zones the bundled fallback would otherwise supply.
   */
  setZones(geojson) {
    const features = Array.isArray(geojson) ? geojson : (geojson?.features ?? []);
    this._zoneFeatures = features;
    this._zonesSet = true;
    this._zoneSource()?.setData({ type: 'FeatureCollection', features });
    return this;
  }

  /** Toggle zone rendering without discarding the data. */
  setZonesVisible(visible) {
    if (!this.ready) return this;
    const v = visible ? 'visible' : 'none';
    [L.zoneFill, L.zoneLine].forEach(id => {
      if (this.map.getLayer(id)) this.map.setLayoutProperty(id, 'visibility', v);
    });
    return this;
  }

  /* ── routing ────────────────────────────────────────── */

  /**
   * Provide the road geometry to route over — typically the same GeoJSON
   * passed as `basemap`. Building the graph is deferred to the first
   * `route()` call and cached; call this again (or with `null`) to replace
   * or clear it, which drops the cache.
   */
  setRoadNetwork(geojson) {
    this._roadNetworkGeoJson = geojson || null;
    this._roadGraph = null;
    return this;
  }

  _ensureRoadGraph() {
    if (!this._roadNetworkGeoJson) return null;
    if (!this._roadGraph) this._roadGraph = buildRoadGraph(this._roadNetworkGeoJson);
    return this._roadGraph;
  }

  /**
   * Distance and time between two points along the road network set via
   * `setRoadNetwork()`. Throws if no road network has been provided — use
   * `estimateTravel()` for an always-available straight-line figure instead
   * of silently downgrading accuracy.
   *
   * @param {[number,number]} from
   * @param {[number,number]} to
   * @param {object} [opts] see `findRoute()` in routing.js
   * @returns {object|null} null if the points aren't reachable on the network
   */
  route(from, to, opts) {
    const graph = this._ensureRoadGraph();
    if (!graph) {
      throw new Error('[mapkit] route() needs setRoadNetwork() first — or use estimateTravel() for a straight-line figure');
    }
    return findRoute(graph, from, to, opts);
  }

  /** Straight-line distance/time estimate — no road network required. */
  estimateTravel(from, to, opts) {
    return estimateTravel(from, to, opts);
  }

  _routeSource() { return this.map?.getSource(SRC_ROUTE); }

  /**
   * Find a path between two points and draw it on the map.
   *
   * This is `route()` plus rendering: the same graph, the same Dijkstra, but
   * the result also becomes a visible line with endpoint dots, and is emitted
   * as `route:change`. On the shipped campus map the road network is already
   * wired up (see `_resolveBasemap`), so this works with no setup.
   *
   * Returns the same shape as `route()`, or `null` when the two points aren't
   * connected — in which case any previously drawn route is cleared, so the
   * map never shows a stale path next to a failed lookup.
   *
   * @param {[number,number]} from
   * @param {[number,number]} to
   * @param {object} [opts] `fit` (default true) frames the result; the rest
   *   goes to `route()` — see `findRoute()` in routing.js.
   */
  showRoute(from, to, opts = {}) {
    const { fit = true, ...routeOpts } = opts;
    const result = this.route(from, to, routeOpts);

    if (!result) {
      this.clearRoute();
      return null;
    }

    this._route = result;
    this._routeSource()?.setData({
      type: 'FeatureCollection',
      features: [
        { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: result.path } },
        { type: 'Feature', properties: { role: 'from' }, geometry: { type: 'Point', coordinates: result.snappedFrom.coord } },
        { type: 'Feature', properties: { role: 'to' }, geometry: { type: 'Point', coordinates: result.snappedTo.coord } },
      ],
    });

    if (fit && this.map) {
      const bounds = boundsOfPath(result.path);
      // Bottom padding clears the directions panel, which overlays the map.
      if (bounds) this.fitBounds(bounds, { padding: { top: 70, left: 60, right: 60, bottom: 150 } });
    }

    this._emit('route:change', result);
    return result;
  }

  /** Remove the drawn route. Emits `route:change` with `null`. */
  clearRoute() {
    this._route = null;
    this._routeSource()?.setData(EMPTY_FC);
    this._emit('route:change', null);
    return this;
  }

  /** The currently drawn route, or null. */
  getRoute() { return this._route; }

  /* ── trails ─────────────────────────────────────────── */

  _syncTrails() {
    this.map?.getSource(SRC_TRAILS)?.setData(this._trails);
  }

  /** The trek routes on the map. */
  getTrails() { return this._trails.features.map(f => ({ ...f.properties, geometry: f.geometry })); }

  /** Show or hide the trail overlay without discarding it. */
  setTrailsVisible(visible) {
    if (!this.ready) return this;
    const v = visible ? 'visible' : 'none';
    [L.trailCasing, L.trailLine].forEach(id => {
      if (this.map.getLayer(id)) this.map.setLayoutProperty(id, 'visibility', v);
    });
    return this;
  }

  /** Frame one trail by id. */
  showTrail(id, opts = {}) {
    const trail = this._trails.features.find(f => f.properties.id === id);
    if (!trail) return null;
    const bounds = boundsOfPath(trail.geometry.coordinates);
    if (bounds) this.fitBounds(bounds, { padding: { top: 70, left: 60, right: 60, bottom: 170 }, ...opts });
    return { ...trail.properties, geometry: trail.geometry };
  }

  /* ── geofenced quests ───────────────────────────────── */

  _syncQuests() {
    this.map?.getSource(SRC_QUESTS)?.setData({
      type: 'FeatureCollection',
      features: this._quests.map(q => ({
        type: 'Feature',
        properties: {
          id: q.id, name: q.name, radius: q.radius,
          active: this._activeQuests.has(q.id),
        },
        geometry: { type: 'Point', coordinates: [q.lng, q.lat] },
      })),
    });
  }

  /** Every quest on the map, each flagged with whether it's currently active. */
  getQuests() {
    return this._quests.map(q => ({ ...q, active: this._activeQuests.has(q.id) }));
  }

  /**
   * Evaluate a position against every quest geofence.
   *
   * Split out from the geolocation watch so quests can also be driven by a
   * simulated position — which is the only practical way to build or demo
   * this feature, since the alternative is physically walking to each one.
   *
   * @param {[number,number]} position
   * @param {number} [accuracy] Fix accuracy in metres, if known.
   */
  updatePosition(position, accuracy) {
    const [lng, lat] = position;
    if (!Number.isFinite(lng) || !Number.isFinite(lat)) return this;

    let changed = false;

    for (const quest of this._quests) {
      const distance = haversineDistance([lng, lat], [quest.lng, quest.lat]);
      const inside = this._activeQuests.has(quest.id);

      /*
       * Hysteresis: enter at the radius, leave only 25% past it.
       *
       * A consumer GPS fix wanders by tens of metres even standing still, so
       * a single threshold makes a quest fire, unfire and fire again while
       * someone stands at its edge — which as a UI means a card flickering in
       * and out. The dead band costs nothing and removes the flapping
       * entirely.
       */
      const threshold = inside ? quest.radius * 1.25 : quest.radius;

      if (!inside && distance <= threshold) {
        this._activeQuests.add(quest.id);
        changed = true;
        this._emit('quest:enter', { ...quest, distanceMeters: Math.round(distance), accuracy });
      } else if (inside && distance > threshold) {
        this._activeQuests.delete(quest.id);
        changed = true;
        this._emit('quest:leave', { ...quest, distanceMeters: Math.round(distance) });
      }
    }

    if (changed) this._syncQuests();
    return this;
  }

  /**
   * Watch the device position and fire `quest:enter` / `quest:leave` as it
   * crosses each geofence. Also drops the usual location dot.
   *
   * Wants a real fix, so `enableHighAccuracy` is on: a network-derived
   * position can be hundreds of metres out, which for a 45 m geofence means
   * quests that trigger from the wrong building or never trigger at all.
   */
  startQuests({ fly = false } = {}) {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      this._emit('error', new Error('[mapkit] geolocation unavailable, so quests cannot activate'));
      return this;
    }
    if (this._questWatchId != null) return this;

    this._questWatchId = navigator.geolocation.watchPosition(
      ({ coords }) => {
        const { longitude: lng, latitude: lat, accuracy } = coords;
        this._emit('locate', { lng, lat, accuracy });
        if (fly && this.map) this.map.easeTo({ center: [lng, lat], duration: 800 });
        this.updatePosition([lng, lat], accuracy);
      },
      err => this._emit('error', err),
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 15000 },
    );
    return this;
  }

  /** Stop watching. Quests already entered stay active until `resetQuests()`. */
  stopQuests() {
    if (this._questWatchId != null && typeof navigator !== 'undefined') {
      navigator.geolocation.clearWatch(this._questWatchId);
      this._questWatchId = null;
    }
    return this;
  }

  /** Clear every active quest without emitting `quest:leave`. */
  resetQuests() {
    this._activeQuests.clear();
    this._syncQuests();
    return this;
  }

  /**
   * Every place on the map that can be a route endpoint: the business
   * listings, plus each zone reduced to a single point.
   *
   * Zones are areas, not points, so they get the centroid of their outer ring
   * — good enough to route "to the district" and the only sensible answer
   * when the destination is a polygon. `route()` snaps to the nearest road
   * regardless, so a centroid landing inside a building is harmless.
   */
  getLocations() {
    const places = [];

    for (const m of this._markers ?? []) {
      const lng = m.lng ?? m.longitude;
      const lat = m.lat ?? m.latitude;
      if (!Number.isFinite(lng) || !Number.isFinite(lat)) continue;
      places.push({
        id: m.id ?? `${lng},${lat}`,
        name: m.label ?? m.name ?? String(m.id ?? 'Unnamed'),
        kind: 'business',
        lng,
        lat,
      });
    }

    for (const f of this._zoneFeatures ?? []) {
      const centre = ringCentroid(f.geometry);
      if (!centre) continue;
      places.push({
        id: f.properties?.id ?? f.properties?.name,
        name: f.properties?.name ?? 'Unnamed area',
        kind: 'district',
        lng: centre[0],
        lat: centre[1],
      });
    }

    return places;
  }

  /* ── camera ─────────────────────────────────────────── */

  flyTo(opts) { this.map?.flyTo(opts); return this; }
  easeTo(opts) { this.map?.easeTo(opts); return this; }
  zoomIn() { this.map?.zoomIn({ duration: 300 }); return this; }
  zoomOut() { this.map?.zoomOut({ duration: 300 }); return this; }
  fitBounds(bounds, opts = {}) { this.map?.fitBounds(bounds, { padding: 60, duration: 800, ...opts }); return this; }

  recenter(center = this.options.center, zoom = this.options.zoom) {
    this.map?.flyTo({ center, zoom, duration: 900 });
    return this;
  }

  getView() {
    if (!this.map) return null;
    const c = this.map.getCenter();
    return { lng: c.lng, lat: c.lat, zoom: this.map.getZoom() };
  }

  /** Name of the zone under the map centre, or null. */
  getRegion() { return this._region; }

  /* ── geolocation ────────────────────────────────────── */

  /**
   * Watch the device position and drop a pulsing dot.
   * Emits `locate` with `{ lng, lat, accuracy }`.
   */
  startLocate({ element, fly = true } = {}) {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      this._emit('error', new Error('[mapkit] geolocation unavailable'));
      return this;
    }
    this._geoWatchId = navigator.geolocation.watchPosition(
      ({ coords }) => {
        const { longitude: lng, latitude: lat, accuracy } = coords;
        if (this.map) {
          if (!this._userMarker) {
            const el = element || defaultUserDot();
            this._userMarker = new this._gl.Marker({ element: el, anchor: 'center' })
              .setLngLat([lng, lat]).addTo(this.map);
            if (fly) this.map.flyTo({ center: [lng, lat], zoom: 16, duration: 1200 });
          } else {
            this._userMarker.setLngLat([lng, lat]);
          }
        }
        this._emit('locate', { lng, lat, accuracy });
      },
      err => this._emit('error', err),
      { enableHighAccuracy: true, maximumAge: 10000, timeout: 10000 },
    );
    return this;
  }

  stopLocate() {
    if (this._geoWatchId != null && typeof navigator !== 'undefined') {
      navigator.geolocation.clearWatch(this._geoWatchId);
      this._geoWatchId = null;
    }
    return this;
  }
}

/**
 * A container with no height is the other classic "my map is invisible" cause —
 * `<MapCanvas>` fills its parent, and a parent that never got a height gives it
 * zero. MapLibre mounts happily into it and draws nothing, so say it out loud.
 */
function warnIfCollapsed(container) {
  const rect = container?.getBoundingClientRect?.();
  if (!rect || (rect.width >= 1 && rect.height >= 1)) return null;
  const size = `${Math.round(rect.width)}×${Math.round(rect.height)}px`;
  console.warn(
    `[mapkit] the map container is ${size}, so nothing will be visible. ` +
    'Give it (or its parent) an explicit height.',
  );
  /*
   * Returned as well as logged. A collapsed container is the single most
   * common "the map doesn't work" report, and it is invisible by definition:
   * the map mounts perfectly, draws correctly, and occupies no space. A
   * console warning only helps someone who already suspects the map — the
   * React binding turns this into something on screen instead.
   */
  return {
    code: 'no-height',
    title: 'Map container has no height',
    detail: `The element the map mounts into is ${size}. <MapCanvas> fills its `
      + 'parent rather than sizing itself, so give the parent a height — '
      + "e.g. <div style={{ height: '100vh' }}>.",
  };
}

/**
 * Area-weighted centroid of a polygon's outer ring.
 *
 * The shoelace centroid rather than an average of the vertices: OSM rings
 * sample their edges unevenly, so a plain mean drifts toward whichever side
 * carries more points and can land outside a concave shape entirely.
 * Degenerate rings (zero area) fall back to the vertex mean.
 */
function ringCentroid(geometry) {
  const ring = geometry?.type === 'Polygon' ? geometry.coordinates?.[0]
    : geometry?.type === 'MultiPolygon' ? geometry.coordinates?.[0]?.[0]
      : null;
  if (!ring || ring.length < 3) return null;

  let twiceArea = 0, x = 0, y = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [x0, y0] = ring[j];
    const [x1, y1] = ring[i];
    const cross = x0 * y1 - x1 * y0;
    twiceArea += cross;
    x += (x0 + x1) * cross;
    y += (y0 + y1) * cross;
  }

  if (twiceArea === 0) {
    const n = ring.length;
    return [ring.reduce((s, p) => s + p[0], 0) / n, ring.reduce((s, p) => s + p[1], 0) / n];
  }
  return [x / (3 * twiceArea), y / (3 * twiceArea)];
}

/** Bounding box of a polyline, as the `[[w, s], [e, n]]` fitBounds expects. */
function boundsOfPath(path) {
  if (!path?.length) return null;
  let w = Infinity, s = Infinity, e = -Infinity, n = -Infinity;
  for (const [lng, lat] of path) {
    if (lng < w) w = lng;
    if (lng > e) e = lng;
    if (lat < s) s = lat;
    if (lat > n) n = lat;
  }
  return [[w, s], [e, n]];
}

function defaultUserDot() {
  const el = document.createElement('div');
  el.style.cssText =
    'width:16px;height:16px;border-radius:50%;background:#2DE2E6;' +
    'border:2.5px solid #fff;box-shadow:0 0 0 6px rgba(45,226,230,0.22),0 0 16px rgba(45,226,230,0.9);';
  return el;
}

export const LAYER_IDS = L;
export const SOURCE_IDS = { markers: SRC_MARKERS, zones: SRC_ZONES };
