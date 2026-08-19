/**
 * The bundled campus basemap — what a zero-config map renders.
 *
 * This is TEC's own campus: the same OSM extract, zone polygons and business
 * listings the production app (`../TEC/src/components/Map.jsx`) already
 * ships, reduced for distribution. The basemap is derived from an OSM
 * extract — see scripts/gen-basemap.mjs; districts and businesses are
 * hand-curated via packages/admin — see scripts/gen-overlays.mjs. Kept
 * behind its own entry point (`tec-mapkit/campus`) and loaded by the engine
 * with a dynamic `import()`, so this becomes a separate lazy chunk that
 * never lands in your bundle unless a map actually falls back to it. Pass
 * your own `basemap` and this file is never fetched.
 *
 * @example
 * // Explicit — same data, no fallback involved.
 * import { campusBasemap, campusDistricts, campusBusinesses } from 'tec-mapkit/campus';
 * <MapCanvas basemap={campusBasemap} zones={campusDistricts} markers={campusBusinesses} />
 */
import { CAMPUS_BASEMAP, CAMPUS_BOUNDS } from './campus/basemap.js';
import { CAMPUS_DISTRICTS } from './campus/districts.js';
import { CAMPUS_BUSINESSES } from './campus/businesses.js';
import { CAMPUS_TRAILS } from './campus/trails.js';
import { CAMPUS_QUESTS } from './campus/quests.js';

/**
 * Road/landuse/water geometry for the campus, tagged the way `createMapStyle()`
 * expects (`landuse`, `natural`, `leisure`, `waterway`, `highway`). Also usable
 * directly for routing — it carries `oneway`, so `engine.setRoadNetwork(campusBasemap)`
 * works without a second fetch of the full extract.
 */
export const campusBasemap = CAMPUS_BASEMAP;

/** The named campus zones. Ready to hand to `zones`. */
export const campusDistricts = CAMPUS_DISTRICTS;

/**
 * Business listings curated via packages/admin. Marker-shaped — ready to
 * hand to `markers` / `setMarkers()` directly, same as any caller-supplied
 * marker list.
 */
export const campusBusinesses = CAMPUS_BUSINESSES;

/**
 * Trek routes as a FeatureCollection of LineStrings, each carrying `name`,
 * `difficulty`, `color`, `description` and a `distanceMeters` measured from
 * the geometry at build time.
 */
export const campusTrails = CAMPUS_TRAILS;

/**
 * Geofenced side-quests: `{ id, name, lng, lat, radius, prompt, reward }`.
 * `startQuests()` watches the device position and fires `quest:enter` when
 * someone walks inside one.
 */
export const campusQuests = CAMPUS_QUESTS;

/**
 * Camera framing, derived from the coverage the basemap was actually clipped
 * to rather than hand-picked.
 *
 * `maxBounds` is `CAMPUS_BOUNDS` verbatim — the same box gen-basemap.mjs cut
 * the geometry to — so the camera physically cannot reach a region with no
 * data in it. `minZoom` is set so a full viewport still fits inside that box:
 * at ~30°N a zoom of 12.5 shows roughly 11 km across, which is the box's own
 * width. Zooming out further would frame the clip boundary itself, which reads
 * as the map ending rather than as a deliberate campus map.
 */
export const CAMPUS_VIEW = {
  center: [77.9620, 30.4020],
  zoom: 14,
  minZoom: 12.5,
  maxZoom: 18,
  maxBounds: CAMPUS_BOUNDS,
};

/** The box the shipped geometry covers. Re-exported so callers can test a
 *  point against the map's real extent rather than guessing at it. */
export { CAMPUS_BOUNDS };
