import type { Marker, Quest } from './index';

/**
 * `tec-mapkit/campus` — the data the map ships with, readable directly.
 *
 * The map loads this itself (as a lazy chunk), so you never need to pass it
 * anywhere — and since the public API doesn't accept geometry, you can't.
 * This entry point is for reading: listing the places on the map, testing a
 * point against the covered area, matching the camera framing.
 */

/**
 * The campus OSM extract: roads, landuse, water — tagged `landuse` /
 * `natural` / `leisure` / `waterway` / `highway`. Clipped to `CAMPUS_BOUNDS`
 * and simplified; carries `oneway`, and is what `engine.route()` routes over.
 */
export declare const campusBasemap: GeoJSON.FeatureCollection;

/**
 * The named campus districts, each carrying `id`, `name`, `color`, `accent`
 * and `description`. Authored via packages/admin.
 */
export declare const campusDistricts: GeoJSON.FeatureCollection;

/** Business listings authored via packages/admin. */
export declare const campusBusinesses: Marker[];

/**
 * Trek routes as a FeatureCollection of LineStrings, each carrying `name`,
 * `difficulty`, `color`, `description` and a `distanceMeters` measured from
 * the geometry at build time.
 */
export declare const campusTrails: GeoJSON.FeatureCollection;

/** Geofenced side-quests. See `startQuests()` on the engine. */
export declare const campusQuests: Quest[];

/**
 * The box the shipped geometry was clipped to. `CAMPUS_VIEW.maxBounds` is
 * this exact value, so the camera can't reach a region with no data in it.
 */
export declare const CAMPUS_BOUNDS: [[number, number], [number, number]];

/** Camera framing the map applies by default, derived from `CAMPUS_BOUNDS`. */
export declare const CAMPUS_VIEW: {
  center: [number, number];
  zoom: number;
  minZoom: number;
  maxZoom: number;
  maxBounds: [[number, number], [number, number]];
};
