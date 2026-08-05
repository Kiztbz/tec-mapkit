/**
 * `tec-mapkit/campus` — the bundled TEC campus basemap and its zones.
 *
 * Imported automatically (as a lazy chunk) when a map is created with no
 * `basemap` and no `style`. Import it yourself when you want the same data
 * without relying on the fallback.
 */

/**
 * TEC's campus OSM extract: roads, landuse, water — tagged `landuse` /
 * `natural` / `leisure` / `waterway` / `highway`, the tags
 * `createMapStyle()`'s layers filter on. Also carries `oneway`, so it works
 * directly with `engine.setRoadNetwork()` / `buildRoadGraph()` for routing,
 * with no second fetch of the source extract.
 */
export declare const campusBasemap: GeoJSON.FeatureCollection;

/**
 * The four named campus zones (32 Bigha, Maggie Point, District 3, Aravali),
 * each carrying `name`, `color`, `accent` and `description`. Ready to pass as
 * `zones`.
 */
export declare const campusDistricts: GeoJSON.FeatureCollection;

/**
 * Camera framing applied automatically by the fallback: centred on campus,
 * clamped to roughly the extract's own coverage.
 */
export declare const CAMPUS_VIEW: {
  center: [number, number];
  zoom: number;
  minZoom: number;
  maxZoom: number;
  maxBounds: [[number, number], [number, number]];
};
