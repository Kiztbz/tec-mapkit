import type * as React from 'react';
import type {
  LngLat,
  MapEngine,
  MapView,
  Marker,
  MarkerClickEvent,
  Palette,
  RegionChangeEvent,
} from './index';

export interface MapCanvasProps {
  /* Construction — read once on mount. */
  /** Defaults to the campus centre when the bundled basemap is the fallback,
   *  `[0, 0]` otherwise. */
  center?: LngLat;
  /** Defaults to `11.5` on the bundled campus basemap, `12` otherwise. */
  zoom?: number;
  /** Defaults to the campus extract's own coverage on the bundled fallback. */
  minZoom?: number;
  maxZoom?: number;
  maxBounds?: [LngLat, LngLat];
  palette?: string | Palette;
  /** Omit it and the bundled TEC campus basemap loads as a lazy chunk; pass
   *  `false` for a blank map. */
  basemap?: string | object | false;
  /** Attribution for `basemap`. Defaults to an OSM credit — the bundled campus
   *  basemap is a real OSM extract, so this applies to it too — pass `false`
   *  only if your basemap isn't OpenStreetMap-derived. */
  attribution?: string | false;
  /** Glyph PBF URL template for `text-field` layers (cluster-count numbers).
   *  Defaults to a free public font server; pass `false` only alongside
   *  `clustering={false}`. */
  glyphs?: string | false;
  /** Show the bundled campus zones when the campus basemap is the fallback.
   *  Ignored once `zones` is supplied. Default `true`. */
  districts?: boolean;
  /** Full MapLibre style spec or a style URL. Distinct from the CSS `style`. */
  mapStyle?: object | string;
  maplibregl?: unknown;
  clustering?: boolean;
  clusterRadius?: number;
  clusterMaxZoom?: number;
  categoryColors?: Record<string, string>;
  categorySymbols?: Record<string, string>;
  flyIn?: { zoom?: number; duration?: number; delay?: number } | null;
  interactive?: boolean;
  dragRotate?: boolean;

  /* Live data. */
  markers?: Marker[];
  zones?: GeoJSON.FeatureCollection | GeoJSON.Feature[];
  activeMarkerId?: string | number | null;
  zonesVisible?: boolean;
  /** GeoJSON with `highway`-tagged roads, for engine.route(). Same shape as `basemap`. */
  roadNetwork?: GeoJSON.FeatureCollection;

  /* Callbacks. */
  onReady?: (engine: MapEngine) => void;
  onMarkerClick?: (marker: MarkerClickEvent) => void;
  onClusterClick?: (cluster: { count: number; lngLat: LngLat }) => void;
  onZoneClick?: (props: Record<string, unknown>) => void;
  onMove?: (view: MapView) => void;
  onRegionChange?: (region: RegionChangeEvent | null) => void;
  onError?: (err: Error) => void;

  className?: string;
  /** CSS for the wrapping element. Not the map style — see `mapStyle`. */
  style?: React.CSSProperties;
  children?: React.ReactNode;
}

export declare const MapCanvas: React.FC<MapCanvasProps>;

export declare function useMapEngine(): {
  engine: MapEngine | null;
  engineRef: React.MutableRefObject<MapEngine | null>;
  onReady: (engine: MapEngine) => void;
  view: MapView | null;
  region: string | null;
};
