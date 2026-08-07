export type LngLat = [number, number];

export interface Marker {
  id?: string | number;
  lng?: number;
  lat?: number;
  longitude?: number;
  latitude?: number;
  label?: string;
  name?: string;
  category?: string;
  color?: string;
  /** Higher values win icon-collision sorting. */
  weight?: number;
  [key: string]: unknown;
}

export interface MarkerClickEvent {
  id: string;
  label: string;
  category: string;
  color: string;
  lngLat: LngLat;
  /** Every field on the listing that mapkit does not itself use. */
  meta: Record<string, unknown>;
}

export interface MapView {
  lng: number;
  lat: number;
  zoom: number;
}

export interface RegionChangeEvent {
  name: string;
  feature: GeoJSON.Feature;
}

/** A place on the map that can be a route endpoint. */
export interface MapLocation {
  id: string | number;
  name: string;
  kind: 'business' | 'district';
  lng: number;
  lat: number;
}

export type MapkitEvent =
  | 'ready'
  | 'move'
  | 'marker:click'
  | 'cluster:click'
  | 'zone:click'
  | 'zone:enter'
  | 'region:change'
  | 'route:change'
  | 'locate'
  | 'error';

export interface Palette {
  background: string;
  residential: string;
  commercial: string;
  industrial: string;
  park: string;
  water: string;
  waterway: string;
  roadCasing: string;
  motorway: string;
  primary: string;
  tertiary: string;
  service: string;
}

/**
 * Options control how the shipped campus map looks and behaves.
 *
 * There is deliberately no way to supply your own basemap, zones, markers or
 * road network: this package renders the one map it ships with. Passing such
 * an option logs a warning and is ignored.
 */
export interface MapEngineOptions {
  container: HTMLElement;
  /** MapLibre module. Falls back to `window.maplibregl`, then to importing
   *  the `maplibre-gl` peer dependency. */
  maplibregl?: unknown;
  palette?: keyof typeof PALETTES | Palette;
  /** Attribution shown for the basemap. Defaults to an OSM credit — the campus
   *  basemap is a real OSM extract, so this is a licence obligation, not a
   *  style choice. See the README's attribution note before changing it. */
  attribution?: string | false;
  /** Glyph PBF URL template for `text-field` layers (cluster-count numbers).
   *  Defaults to a free public font server; pass `false` only alongside
   *  `clustering: false` — a symbol layer using `text-field` with no glyphs
   *  source fails MapLibre's style validation. */
  glyphs?: string | false;
  /** Show the campus districts. Default `true`. */
  districts?: boolean;
  /** Show the campus business listings. Default `true`. */
  businesses?: boolean;
  /** Defaults to the campus centre. */
  center?: LngLat;
  /** Defaults to `14`. */
  zoom?: number;
  /** Default `12.5` — below that the viewport is wider than the shipped
   *  geometry, so the clip boundary itself comes into frame. */
  minZoom?: number;
  maxZoom?: number;
  /** Defaults to the box the basemap was clipped to, so the camera can't
   *  reach a region with no data in it. */
  maxBounds?: [LngLat, LngLat];
  interactive?: boolean;
  dragRotate?: boolean;
  /** Defaults to `false` when the business listings are showing — clustering's
   *  minzoom for individual pins is `clusterMaxZoom`, which would leave a
   *  curated handful of pins invisible on first paint. */
  clustering?: boolean;
  clusterRadius?: number;
  clusterMaxZoom?: number;
  /** Colour of the drawn route line and its endpoint dots. Default `#2DE2E6`. */
  routeColor?: string;
  pinSize?: number;
  categoryColors?: Record<string, string>;
  categorySymbols?: Record<string, string>;
  flyIn?: { zoom?: number; duration?: number; delay?: number } | null;
}

export declare class MapEngine {
  constructor(options: MapEngineOptions);
  readonly map: unknown;
  readonly ready: boolean;

  /** Subscribe; returns an unsubscribe function. */
  on(event: 'ready', handler: (engine: MapEngine) => void): () => void;
  on(event: 'move', handler: (view: MapView) => void): () => void;
  on(event: 'marker:click', handler: (marker: MarkerClickEvent) => void): () => void;
  on(event: 'cluster:click', handler: (c: { count: number; lngLat: LngLat }) => void): () => void;
  on(event: 'zone:click' | 'zone:enter', handler: (props: Record<string, unknown>) => void): () => void;
  on(event: 'region:change', handler: (region: RegionChangeEvent | null) => void): () => void;
  on(event: 'route:change', handler: (route: RouteResult | null) => void): () => void;
  on(event: 'locate', handler: (p: { lng: number; lat: number; accuracy: number }) => void): () => void;
  on(event: 'error', handler: (err: Error) => void): () => void;
  off(event: MapkitEvent, handler: (...args: never[]) => void): void;

  mount(): Promise<MapEngine>;
  destroy(): void;

  /** Highlight one listing by id, or `null` to clear. */
  setActiveMarker(id: string | number | null): this;
  /** Toggle the district overlay without discarding it. */
  setZonesVisible(visible: boolean): this;

  /* ── directions ─────────────────────────────────────── */

  /** Every place that can be a route endpoint: business listings, plus each
   *  district reduced to its centroid. */
  getLocations(): MapLocation[];
  /** Find a path and draw it. Returns `null` when the points aren't connected,
   *  clearing any previously drawn route. */
  showRoute(from: LngLat, to: LngLat, opts?: RouteOptions & { fit?: boolean }): RouteResult | null;
  /** Remove the drawn route. */
  clearRoute(): this;
  /** The currently drawn route, or `null`. */
  getRoute(): RouteResult | null;
  /** Route without drawing anything. */
  route(from: LngLat, to: LngLat, opts?: RouteOptions): RouteResult | null;
  /** Straight-line distance/time — no road network involved. */
  estimateTravel(from: LngLat, to: LngLat, opts?: EstimateOptions): TravelEstimate;

  /* ── camera ─────────────────────────────────────────── */

  flyTo(opts: object): this;
  easeTo(opts: object): this;
  fitBounds(bounds: [LngLat, LngLat], opts?: object): this;
  zoomIn(): this;
  zoomOut(): this;
  recenter(center?: LngLat, zoom?: number): this;
  getView(): MapView | null;
  /** Name of the district under the map centre, or `null`. */
  getRegion(): string | null;

  startLocate(opts?: { element?: HTMLElement; fly?: boolean }): this;
  stopLocate(): this;
}

/** Default OSM attribution text baked into the basemap source. */
export declare const OSM_ATTRIBUTION: string;

/** Default glyph PBF URL template — MapLibre's free public font server. */
export declare const DEFAULT_GLYPHS: string;

export declare const PALETTES: Record<'midnight' | 'slate' | 'daylight', Palette>;
export declare const DEFAULT_PALETTE: string;
export declare const midnight: Palette;
export declare const slate: Palette;
export declare const daylight: Palette;

export declare function categoryColor(category: string, overrides?: Record<string, string>): string;
export declare function categorySymbol(category: string, overrides?: Record<string, string>): string;

export declare function pointInPolygon(point: LngLat, ring: LngLat[]): boolean;
export declare function featureAtPoint(point: LngLat, features?: GeoJSON.Feature[]): GeoJSON.Feature | null;
export declare function boundsOf(features?: GeoJSON.Feature[], pad?: number): [LngLat, LngLat] | null;
/** Great-circle distance in metres. */
export declare function haversineDistance(a: LngLat, b: LngLat): number;
/** Summed great-circle distance along a polyline, in metres. */
export declare function pathLength(coords: LngLat[]): number;

export declare function formatDistance(metres: number): string;
export declare function formatDuration(seconds: number): string;

/* ── routing types ────────────────────────────────────── */

export type TravelMode = 'walking' | 'cycling' | 'driving' | 'transit';

export interface RouteOptions {
  weight?: 'time' | 'distance';
  /** Reject the route if either endpoint is farther than this from the network. Default 500. */
  maxSnapMeters?: number;
}

export interface SnapResult {
  id: string;
  coord: LngLat;
  distanceMeters: number;
}

export interface RouteResult {
  distanceMeters: number;
  durationSeconds: number;
  /** Polyline of the actual path along the road network. */
  path: LngLat[];
  snappedFrom: SnapResult;
  snappedTo: SnapResult;
}

export interface EstimateOptions {
  mode?: TravelMode;
  /** Overrides the mode's preset speed. */
  speedKmh?: number;
}

export interface TravelEstimate {
  distanceMeters: number;
  durationSeconds: number;
  mode: TravelMode;
  straightLine: true;
}

export declare const ROAD_SPEEDS_KMH: Record<string, number>;
export declare const TRAVEL_MODE_SPEEDS_KMH: Record<TravelMode, number>;
export declare function estimateTravel(from: LngLat, to: LngLat, opts?: EstimateOptions): TravelEstimate;

export declare const LAYER_IDS: Record<string, string>;
export declare const SOURCE_IDS: { markers: string; zones: string; route: string };
