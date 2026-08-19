import type * as React from 'react';
import type {
  LngLat,
  MapEngine,
  MapView,
  MarkerClickEvent,
  Palette,
  Partner,
  QuestEvent,
  RegionChangeEvent,
  RouteResult,
  Trail,
} from './index';

/**
 * Props control how the shipped campus map looks and behaves.
 *
 * There is deliberately no `basemap`, `zones`, `markers`, `roadNetwork` or
 * `mapStyle`: this package renders the one map it ships with. Passing any of
 * them logs a warning and is ignored.
 */
export interface MapCanvasProps {
  /**
   * Licence key. **Required** — without a valid one the map renders a short
   * "unavailable" notice, loads no data, and `onError` fires with a
   * `LicenseError`.
   */
  apiKey: string;

  /* Construction — read once on mount. */
  /** Defaults to the campus centre. */
  center?: LngLat;
  /** Defaults to `14`. */
  zoom?: number;
  /** Default `12.5` — below that the viewport is wider than the shipped
   *  geometry, so the clip boundary itself comes into frame. */
  minZoom?: number;
  maxZoom?: number;
  /** Defaults to the box the basemap was clipped to. */
  maxBounds?: [LngLat, LngLat];
  palette?: string | Palette;
  /** Attribution for the basemap. Defaults to an OSM credit — a licence
   *  obligation for this data, not a style choice. */
  attribution?: string | false;
  /** Glyph PBF URL template for `text-field` layers (cluster-count numbers).
   *  Defaults to a free public font server; pass `false` only alongside
   *  `clustering={false}`. */
  glyphs?: string | false;
  maplibregl?: unknown;
  /** Show the campus districts. Default `true`. */
  districts?: boolean;
  /** Show the campus business listings. Default `true`. */
  businesses?: boolean;
  /** Defaults to `false` while the business listings are showing — clustering
   *  would leave a curated handful of pins invisible on first paint. */
  clustering?: boolean;
  clusterRadius?: number;
  clusterMaxZoom?: number;
  categoryColors?: Record<string, string>;
  categorySymbols?: Record<string, string>;
  flyIn?: { zoom?: number; duration?: number; delay?: number } | null;
  interactive?: boolean;
  dragRotate?: boolean;

  /** Show the bundled trek trails. Default `true`. */
  trails?: boolean;
  /** Show the bundled geofenced side-quests. Default `true`. */
  quests?: boolean;
  /**
   * Watch the device position so quests activate when someone walks into one.
   * Default `false` — it prompts for location permission, so it's opt-in.
   */
  watchQuests?: boolean;
  /** Open a card when a listing, trail or quest is selected. Default `true`. */
  infoCard?: boolean;
  /** Overrides the category-to-partner mapping behind the card's CTA. */
  partners?: Partner[];
  onTrailClick?: (trail: Omit<Trail, 'geometry'>) => void;
  onQuestEnter?: (quest: QuestEvent) => void;
  onQuestLeave?: (quest: QuestEvent) => void;

  /* Directions. */
  /** Show the built-in directions panel: pick two of the map's own places (or
   *  drop a pin) and the route between them is drawn. Default `false`. */
  directions?: boolean;
  /** Colour of the drawn route line and its endpoint dots. */
  routeColor?: string;
  /** Fired with the route result whenever it changes, or `null` when cleared. */
  onRouteChange?: (route: RouteResult | null) => void;

  /* Live. */
  activeMarkerId?: string | number | null;
  zonesVisible?: boolean;

  /* Callbacks. */
  onReady?: (engine: MapEngine) => void;
  onMarkerClick?: (marker: MarkerClickEvent) => void;
  onClusterClick?: (cluster: { count: number; lngLat: LngLat }) => void;
  onZoneClick?: (props: Record<string, unknown>) => void;
  onMove?: (view: MapView) => void;
  onRegionChange?: (region: RegionChangeEvent | null) => void;
  onError?: (err: Error) => void;

  className?: string;
  /** CSS for the wrapping element. */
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
