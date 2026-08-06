/**
 * tec-mapkit — embeddable dark vector map engine.
 *
 * Core entry point. Framework-agnostic; no React import here.
 * React consumers should use `tec-mapkit/react`.
 */

export { MapEngine, LAYER_IDS, SOURCE_IDS } from './engine.js';
export { createMapStyle, OSM_ATTRIBUTION, DEFAULT_GLYPHS } from './style.js';
export { PALETTES, DEFAULT_PALETTE, midnight, slate, daylight } from './palette.js';
export {
  createPinImage,
  categoryColor,
  categorySymbol,
  markersToFeatureCollection,
  EMPTY_FC,
} from './markers.js';
export { pointInPolygon, featureAtPoint, boundsOf, haversineDistance, pathLength } from './geo.js';
export { styleUrl, fetchZones, mapkitRemote } from './remote.js';
export {
  buildRoadGraph,
  findRoute,
  shortestPath,
  nearestNode,
  estimateTravel,
  ROAD_SPEEDS_KMH,
  TRAVEL_MODE_SPEEDS_KMH,
} from './routing.js';
export { formatDistance, formatDuration } from './units.js';
