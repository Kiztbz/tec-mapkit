/**
 * The bundled campus basemap — what a zero-config map renders.
 *
 * This is TEC's own campus: the same OSM extract and zone polygons the
 * production app (`../TEC/src/components/Map.jsx`) already ships, reduced for
 * distribution — see scripts/gen-campus.mjs. Kept behind its own entry point
 * (`tec-mapkit/campus`) and loaded by the engine with a dynamic `import()`, so
 * the ~1 MB (gzipped) of geometry becomes a separate lazy chunk that never
 * lands in your bundle unless a map actually falls back to it. Pass your own
 * `basemap` and this file is never fetched.
 *
 * @example
 * // Explicit — same data, no fallback involved.
 * import { campusBasemap, campusDistricts } from 'tec-mapkit/campus';
 * <MapCanvas basemap={campusBasemap} zones={campusDistricts} />
 */
import { CAMPUS_BASEMAP } from './campus/basemap.js';
import { CAMPUS_DISTRICTS } from './campus/districts.js';

/**
 * Road/landuse/water geometry for the campus, tagged the way `createMapStyle()`
 * expects (`landuse`, `natural`, `leisure`, `waterway`, `highway`). Also usable
 * directly for routing — it carries `oneway`, so `engine.setRoadNetwork(campusBasemap)`
 * works without a second fetch of the full extract.
 */
export const campusBasemap = CAMPUS_BASEMAP;

/** The four named campus zones. Ready to hand to `zones`. */
export const campusDistricts = CAMPUS_DISTRICTS;

/**
 * Camera framing that matches the production app: centred on campus, clamped
 * to roughly the extract's own coverage so panning can't wander into a void
 * with no geometry in it.
 */
export const CAMPUS_VIEW = {
  center: [77.9620, 30.4020],
  zoom: 11.5,
  minZoom: 11,
  maxZoom: 18,
  maxBounds: [[77.60, 30.20], [78.25, 30.58]],
};
