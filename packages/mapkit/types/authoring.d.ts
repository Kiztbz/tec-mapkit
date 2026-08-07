/**
 * `tec-mapkit/authoring` — internal entry point for packages/admin.
 * **Not a supported public API.**
 *
 * The admin tool renders districts and businesses that don't exist in the
 * shipped bundle yet, which the public component deliberately refuses to
 * accept. It lives inside this repo, is never deployed, and this entry point
 * carries no compatibility promise — it may change or disappear in any
 * release. Applications want `tec-mapkit/react`.
 */
import type * as React from 'react';
import type { MapCanvasProps } from './react';
import type { LngLat, MapEngineOptions, Marker, RouteResult } from './index';

/** Construction options plus the data ones the public API strips. */
export interface AuthoringOptions extends MapEngineOptions {
  basemap?: string | object | false;
  style?: object | string;
  zones?: GeoJSON.FeatureCollection | GeoJSON.Feature[];
  markers?: Marker[];
  roadNetwork?: GeoJSON.FeatureCollection;
}

export interface AuthoringCanvasProps extends MapCanvasProps {
  basemap?: string | object | false;
  mapStyle?: object | string;
  zones?: GeoJSON.FeatureCollection | GeoJSON.Feature[];
  markers?: Marker[];
  roadNetwork?: GeoJSON.FeatureCollection;
}

export declare class MapEngine {
  constructor(options: AuthoringOptions);
  readonly map: unknown;
  readonly ready: boolean;
  mount(): Promise<MapEngine>;
  destroy(): void;
  setMarkers(markers?: Marker[]): this;
  setZones(geojson: GeoJSON.FeatureCollection | GeoJSON.Feature[]): this;
  setRoadNetwork(geojson: GeoJSON.FeatureCollection | null): this;
  showRoute(from: LngLat, to: LngLat, opts?: object): RouteResult | null;
  [key: string]: unknown;
}

export declare const MapCanvas: React.FC<AuthoringCanvasProps>;
export declare function useMapEngine(): Record<string, unknown>;
export declare function createMapStyle(opts?: Record<string, unknown>): object;
export declare function markersToFeatureCollection(
  markers?: Marker[],
  opts?: { colors?: Record<string, string> },
): GeoJSON.FeatureCollection;
export declare function createPinImage(color: string, glyph: string, size?: number): ImageData;
export declare const EMPTY_FC: GeoJSON.FeatureCollection;
export declare function buildRoadGraph(geojson: GeoJSON.FeatureCollection, opts?: object): unknown;
export declare function findRoute(graph: unknown, from: LngLat, to: LngLat, opts?: object): RouteResult | null;
export declare function shortestPath(graph: unknown, fromId: string, toId: string, opts?: object): unknown;
export declare function nearestNode(graph: unknown, point: LngLat): unknown;
