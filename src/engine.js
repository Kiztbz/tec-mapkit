import { createMapStyle } from './style.js';
import { ensureBaseStyles } from './css.js';
import { featureAtPoint } from './geo.js';
import {
  createPinImage,
  categoryColor,
  categorySymbol,
  markersToFeatureCollection,
  EMPTY_FC,
} from './markers.js';
import { buildRoadGraph, findRoute, estimateTravel } from './routing.js';

const SRC_MARKERS = 'mapkit-markers';
const SRC_ZONES = 'mapkit-zones';
const L = {
  clusters: 'mapkit-clusters',
  clusterCount: 'mapkit-cluster-count',
  pinGlow: 'mapkit-pin-glow',
  pinIcon: 'mapkit-pin-icon',
  pinActive: 'mapkit-pin-active',
  zoneFill: 'mapkit-zone-fill',
  zoneLine: 'mapkit-zone-line',
};

const EVENTS = [
  'ready', 'move', 'marker:click', 'cluster:click',
  'zone:click', 'zone:enter', 'region:change', 'locate', 'error',
];

/**
 * Framework-agnostic map engine.
 *
 * Owns a MapLibre instance and exposes a small imperative surface. It never
 * fetches product data: markers and zones arrive through `setMarkers()` and
 * `setZones()`, and markers start empty.
 *
 * With no `basemap` and no `style` it falls back to the bundled TEC campus
 * basemap and its zones, so a map with nothing configured still renders
 * something real. Pass a `basemap` (or `basemap: false`) and that fallback is
 * never loaded — see `_resolveBasemap()`.
 *
 * @example
 * // Zero config: the bundled campus map + its zones.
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
      maplibregl,
      style,
      palette = 'midnight',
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
      clustering = true,
      clusterRadius = 60,
      clusterMaxZoom = 14,
      pinSize = 28,
      categoryColors = {},
      categorySymbols = {},
      flyIn = null,
      zones,
      districts = true,
    } = options;

    /*
     * `center`/`zoom`/`minZoom`/`maxZoom`/`maxBounds` stay undefined here
     * rather than taking a fixed default: what "unset" should mean depends on
     * which basemap is in play, and that isn't known until mount() has
     * resolved it. The bundled campus fallback wants its own framing; an
     * arbitrary street extract just wants zoom 12 and no bounds clamp.
     */
    this.options = {
      container, style, palette, basemap, attribution, glyphs, center, zoom, minZoom, maxZoom,
      maxBounds, interactive, dragRotate, clustering, clusterRadius,
      clusterMaxZoom, pinSize, categoryColors, categorySymbols, flyIn, districts,
    };

    this._gl = maplibregl || (typeof window !== 'undefined' ? window.maplibregl : null);
    this.map = null;
    this.ready = false;
    /** True once mount() has fallen back to the bundled campus basemap. */
    this.usingBundledCampus = false;

    this._listeners = new Map(EVENTS.map(e => [e, new Set()]));
    this._markers = [];
    this._zoneFeatures = [];
    this._zonesSet = false;
    this._region = null;
    this._activeId = null;
    this._roadNetworkGeoJson = options.roadNetwork || null;
    this._roadGraph = null;
    this._registeredIcons = new Set();
    this._userMarker = null;
    this._geoWatchId = null;
    this._destroyed = false;

    if (zones) this.setZones(zones);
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
    if (typeof window !== 'undefined' && window.maplibregl) {
      this._gl = window.maplibregl;
      return this._gl;
    }
    try {
      const mod = await import('maplibre-gl');
      this._gl = mod.default ?? mod;
    } catch (cause) {
      throw new Error(
        '[mapkit] maplibre-gl not found. Run `npm install maplibre-gl`, or pass ' +
        'the module as the `maplibregl` option if you load it some other way.',
        { cause },
      );
    }
    return this._gl;
  }

  /**
   * Decide what the map is drawing before it is built.
   *
   * Nothing configured means the bundled TEC campus basemap and its zones —
   * a fresh install renders the real map instead of an empty rectangle.
   * `basemap: false` is the way to ask for a genuinely blank canvas, and any
   * explicit `basemap` or `style` skips the import entirely, so the geometry
   * is only ever fetched by maps that use it.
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
        if (o.districts && !this._zonesSet) this.setZones(campus.campusDistricts);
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
  }

  /** Create the MapLibre instance and install layers. Resolves once styled. */
  async mount() {
    const o = this.options;
    if (!o.container) {
      const err = new Error('[mapkit] `container` is required.');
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
    warnIfCollapsed(o.container);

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
            '#2DE2E6', 10, '#FF8A3D', 30, '#FF2E88', 100, '#FFC247'],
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
  }

  /* ── data ───────────────────────────────────────────── */

  /**
   * Replace the rendered markers. Pass `[]` (the default) to render none.
   * @param {Array<{id?:string,lng:number,lat:number,label?:string,category?:string,color?:string}>} markers
   */
  setMarkers(markers = []) {
    this._markers = markers;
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
  if (!rect || (rect.width >= 1 && rect.height >= 1)) return;
  console.warn(
    `[mapkit] the map container is ${Math.round(rect.width)}×${Math.round(rect.height)}px, ` +
    'so nothing will be visible. Give it (or its parent) an explicit height.',
  );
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
