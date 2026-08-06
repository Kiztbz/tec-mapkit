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
  /** Every field you passed that mapkit does not itself use. */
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

export type MapkitEvent =
  | 'ready'
  | 'move'
  | 'marker:click'
  | 'cluster:click'
  | 'zone:click'
  | 'zone:enter'
  | 'region:change'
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

export interface MapEngineOptions {
  container: HTMLElement;
  /** MapLibre module. Falls back to `window.maplibregl`, then to importing
   *  the `maplibre-gl` peer dependency. */
  maplibregl?: unknown;
  /** Full MapLibre style spec, or a URL to one. Overrides palette/basemap. */
  style?: object | string;
  palette?: keyof typeof PALETTES | Palette;
  /** URL or inline GeoJSON for the basemap geometry. Omit it and the bundled
   *  TEC campus basemap loads as a lazy chunk; pass `false` for a blank map. */
  basemap?: string | object | false;
  /** Attribution shown for `basemap`. Defaults to an OSM credit — the bundled
   *  campus basemap is a real OSM extract, so this applies to it too; pass
   *  `false` only if your basemap isn't OpenStreetMap-derived. */
  attribution?: string | false;
  /** Glyph PBF URL template for `text-field` layers (cluster-count numbers).
   *  Defaults to a free public font server; pass `false` only alongside
   *  `clustering: false` — a symbol layer using `text-field` with no glyphs
   *  source fails MapLibre's style validation. */
  glyphs?: string | false;
  /** Zones applied before the first paint, so the map never shows the bundled
   *  campus zones on its way to yours. Also settable via `setZones()`. */
  zones?: GeoJSON.FeatureCollection | GeoJSON.Feature[];
  /** Show the bundled campus zones when the campus basemap is the fallback.
   *  Ignored once `zones` is supplied. Default `true`. */
  districts?: boolean;
  /** Defaults to the campus centre when the bundled basemap is the fallback,
   *  `[0, 0]` otherwise. */
  center?: LngLat;
  /** Defaults to `11.5` on the bundled campus basemap, `12` otherwise. */
  zoom?: number;
  /** Defaults to the campus extract's own coverage on the bundled fallback. */
  minZoom?: number;
  maxZoom?: number;
  maxBounds?: [LngLat, LngLat];
  interactive?: boolean;
  dragRotate?: boolean;
  clustering?: boolean;
  clusterRadius?: number;
  clusterMaxZoom?: number;
  pinSize?: number;
  categoryColors?: Record<string, string>;
  categorySymbols?: Record<string, string>;
  flyIn?: { zoom?: number; duration?: number; delay?: number } | null;
}

export declare class MapEngine {
  constructor(options: MapEngineOptions);
  readonly map: unknown;
  readonly ready: boolean;
  /** True once mount() has fallen back to the bundled campus basemap. */
  readonly usingBundledCampus: boolean;

  /** Subscribe; returns an unsubscribe function. */
  on(event: 'ready', handler: (engine: MapEngine) => void): () => void;
  on(event: 'move', handler: (view: MapView) => void): () => void;
  on(event: 'marker:click', handler: (marker: MarkerClickEvent) => void): () => void;
  on(event: 'cluster:click', handler: (c: { count: number; lngLat: LngLat }) => void): () => void;
  on(event: 'zone:click' | 'zone:enter', handler: (props: Record<string, unknown>) => void): () => void;
  on(event: 'region:change', handler: (region: RegionChangeEvent | null) => void): () => void;
  on(event: 'locate', handler: (p: { lng: number; lat: number; accuracy: number }) => void): () => void;
  on(event: 'error', handler: (err: Error) => void): () => void;
  off(event: MapkitEvent, handler: (...args: never[]) => void): void;

  mount(): Promise<MapEngine>;
  destroy(): void;

  setMarkers(markers?: Marker[]): this;
  clearMarkers(): this;
  setActiveMarker(id: string | number | null): this;
  setZones(geojson: GeoJSON.FeatureCollection | GeoJSON.Feature[]): this;
  setZonesVisible(visible: boolean): this;

  setRoadNetwork(geojson: GeoJSON.FeatureCollection | null): this;
  /** Throws if setRoadNetwork() has not been called. */
  route(from: LngLat, to: LngLat, opts?: RouteOptions): RouteResult | null;
  estimateTravel(from: LngLat, to: LngLat, opts?: EstimateOptions): TravelEstimate;

  flyTo(opts: object): this;
  easeTo(opts: object): this;
  fitBounds(bounds: [LngLat, LngLat], opts?: object): this;
  zoomIn(): this;
  zoomOut(): this;
  recenter(center?: LngLat, zoom?: number): this;

  getView(): MapView | null;
  getRegion(): string | null;

  startLocate(opts?: { element?: HTMLElement; fly?: boolean }): this;
  stopLocate(): this;
}

export declare function createMapStyle(opts?: {
  palette?: string | Palette;
  basemap?: string | object;
  attribution?: string | false;
  glyphs?: string | false;
  sources?: Record<string, unknown>;
  layers?: unknown[];
}): object;

/** Default OSM attribution text baked into a `basemap` source. */
export declare const OSM_ATTRIBUTION: string;

/** Default glyph PBF URL template — MapLibre's free public font server. */
export declare const DEFAULT_GLYPHS: string;

export declare const PALETTES: Record<'midnight' | 'slate' | 'daylight', Palette>;
export declare const DEFAULT_PALETTE: string;
export declare const midnight: Palette;
export declare const slate: Palette;
export declare const daylight: Palette;

export declare function createPinImage(color: string, glyph: string, size?: number): ImageData;
export declare function categoryColor(category: string, overrides?: Record<string, string>): string;
export declare function categorySymbol(category: string, overrides?: Record<string, string>): string;
export declare function markersToFeatureCollection(
  markers?: Marker[],
  opts?: { colors?: Record<string, string> },
): GeoJSON.FeatureCollection;
export declare const EMPTY_FC: GeoJSON.FeatureCollection;

export declare function pointInPolygon(point: LngLat, ring: LngLat[]): boolean;
export declare function featureAtPoint(point: LngLat, features?: GeoJSON.Feature[]): GeoJSON.Feature | null;
export declare function boundsOf(features?: GeoJSON.Feature[], pad?: number): [LngLat, LngLat] | null;
/** Great-circle distance in metres. */
export declare function haversineDistance(a: LngLat, b: LngLat): number;
/** Summed great-circle distance along a polyline, in metres. */
export declare function pathLength(coords: LngLat[]): number;

export declare function formatDistance(metres: number): string;
export declare function formatDuration(seconds: number): string;

/* ── routing ──────────────────────────────────────────── */

export type TravelMode = 'walking' | 'cycling' | 'driving' | 'transit';

export interface RoadGraph {
  nodes: Map<string, LngLat>;
  adjacency: Map<string, { to: string; distanceM: number; timeS: number }[]>;
}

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

export declare function buildRoadGraph(
  geojson: GeoJSON.FeatureCollection,
  opts?: { speeds?: Record<string, number>; filter?: (feature: GeoJSON.Feature) => boolean },
): RoadGraph;
export declare function nearestNode(graph: RoadGraph, point: LngLat): SnapResult | null;
export declare function shortestPath(
  graph: RoadGraph,
  fromId: string,
  toId: string,
  opts?: { weight?: 'time' | 'distance' },
): { nodeIds: string[]; distanceMeters: number; durationSeconds: number } | null;
export declare function findRoute(
  graphOrGeoJson: RoadGraph | GeoJSON.FeatureCollection,
  from: LngLat,
  to: LngLat,
  opts?: RouteOptions,
): RouteResult | null;
export declare function estimateTravel(from: LngLat, to: LngLat, opts?: EstimateOptions): TravelEstimate;

export interface RemoteOptions {
  key: string;
  baseUrl?: string;
  dataset?: string;
  palette?: string;
}
export declare function styleUrl(opts: RemoteOptions): string;
export declare function fetchZones(
  opts: RemoteOptions & { signal?: AbortSignal },
): Promise<GeoJSON.FeatureCollection>;
export declare function mapkitRemote(opts: RemoteOptions): {
  mapStyle: string;
  zones: (signal?: AbortSignal) => Promise<GeoJSON.FeatureCollection>;
};

export declare const LAYER_IDS: Record<string, string>;
export declare const SOURCE_IDS: { markers: string; zones: string };
