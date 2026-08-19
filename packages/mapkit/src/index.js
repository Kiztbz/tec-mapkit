/**
 * tec-mapkit — the campus map, as an npm package.
 *
 * Core entry point. Framework-agnostic; no React import here.
 * React consumers should use `tec-mapkit/react`.
 *
 * What this package renders is fixed: the campus basemap, the districts and
 * business listings curated through packages/admin, and directions over that
 * road network. The API is about how that map looks and behaves — camera,
 * palette, clustering, directions — not what it draws. See restrict.js.
 */
import { MapEngine as MapEngineBase } from './engine.js';
import { publicOptions } from './restrict.js';

/**
 * The campus map engine.
 *
 * Owns a MapLibre instance and exposes a small imperative surface: camera,
 * markers/zone visibility, directions, geolocation and events. The map's data
 * comes from the package, so `mount()` needs nothing but a container.
 *
 * @example
 * const engine = new MapEngine({ container: document.getElementById('map') });
 * await engine.mount();
 * engine.on('marker:click', m => console.log(m.id));
 * engine.showRoute([77.9689, 30.4078], [77.9700, 30.4150]);
 */
export class MapEngine extends MapEngineBase {
  constructor(options = {}) {
    super(publicOptions(options));
  }
}

export { LAYER_IDS, SOURCE_IDS } from './engine.js';

/* Licensing. `verifyLicense` is exported so an app can check a key up front —
 * to show its own message, or to fail a build with a bad key — rather than
 * discovering the problem when the map declines to render. */
export { verifyLicense, LicenseError, LICENSE_PUBLIC_KEY } from './license.js';

/* Partner call-to-actions on the info card. Exported so an integration can
 * add its own partners, or resolve the same link outside the card. */
export { partnerAction, DEFAULT_PARTNERS } from './partners.js';

/* Theming. */
export { PALETTES, DEFAULT_PALETTE, midnight, slate, daylight } from './palette.js';
export { categoryColor, categorySymbol } from './markers.js';
export { OSM_ATTRIBUTION, DEFAULT_GLYPHS } from './style.js';

/* Geometry and formatting helpers — useful alongside the map's own events. */
export { pointInPolygon, featureAtPoint, boundsOf, haversineDistance, pathLength } from './geo.js';
export { formatDistance, formatDuration } from './units.js';

/* Straight-line travel estimates. Routing along the road network is
 * `engine.route()` / `engine.showRoute()` — it uses the shipped geometry, so
 * it is a method on the map rather than a free function taking your GeoJSON. */
export { estimateTravel, ROAD_SPEEDS_KMH, TRAVEL_MODE_SPEEDS_KMH } from './routing.js';
