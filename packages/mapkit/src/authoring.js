/**
 * Internal entry point for packages/admin. **Not a supported public API.**
 *
 * The admin tool is the thing that *produces* the data this package ships, so
 * it is the one consumer that genuinely has to hand the engine its own
 * districts, businesses and basemap — it renders a draft that does not exist
 * in the bundle yet. That is exactly what `tec-mapkit/react` refuses to do
 * (see restrict.js), so the admin imports from here instead.
 *
 * This exists for a tool inside this repo that is never built or deployed. It
 * has no compatibility promise, is not documented on the site, and may change
 * or disappear in any release. If you are reaching for it from an application,
 * the answer you actually want is `tec-mapkit/react`.
 */
export { MapEngine } from './engine.js';
export { default as MapCanvas } from './react/MapCanvas.jsx';
export { default as useMapEngine } from './react/useMapEngine.js';
export { createMapStyle } from './style.js';
export { markersToFeatureCollection, createPinImage, EMPTY_FC } from './markers.js';
export { buildRoadGraph, findRoute, shortestPath, nearestNode } from './routing.js';
