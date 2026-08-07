/**
 * node test/routing.test.mjs
 *
 * Synthetic road network, not the 23MB campus extract — fast, and its
 * shape is deliberately chosen to distinguish "shortest path" bugs from
 * "fastest path" bugs (see the diamond network below).
 */
// Imported from the modules themselves, not the public entry: graph building
// and path-finding over caller-supplied GeoJSON is exactly what the public
// API no longer exposes (see restrict.js), but the engine still runs this
// code against the shipped basemap, so it still needs testing directly.
import { haversineDistance, pathLength } from '../src/geo.js';
import {
  buildRoadGraph, nearestNode, shortestPath, findRoute,
  estimateTravel, TRAVEL_MODE_SPEEDS_KMH,
} from '../src/routing.js';
import { formatDistance, formatDuration } from '../src/units.js';

let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => {
  if (cond) { pass++; console.log('  PASS', name); }
  else { fail++; console.log('  FAIL', name, extra); }
};
const close = (a, b, tol) => Math.abs(a - b) <= tol;

console.log('haversine + pathLength:');
// Known reference: 1 degree of longitude at the equator ≈ 111,320 m
const eqA = [0, 0], eqB = [1, 0];
ok('1° longitude at equator ≈ 111.32km', close(haversineDistance(eqA, eqB), 111320, 200),
  String(haversineDistance(eqA, eqB)));
ok('distance to self is 0', haversineDistance([10, 10], [10, 10]) === 0);
ok('distance is symmetric', haversineDistance(eqA, eqB) === haversineDistance(eqB, eqA));
ok('pathLength sums segments', close(pathLength([[0, 0], [0, 0.001], [0, 0.002]]),
  2 * haversineDistance([0, 0], [0, 0.001]), 0.01));
ok('pathLength of single point is 0', pathLength([[5, 5]]) === 0);

console.log('formatting:');
ok('metres under 1km', formatDistance(420) === '420 m');
ok('km with one decimal under 10km', formatDistance(3400) === '3.4 km');
ok('km rounded above 10km', formatDistance(15200) === '15 km');
ok('negative/NaN distance -> em dash', formatDistance(-1) === '—' && formatDistance(NaN) === '—');
ok('minutes under an hour', formatDuration(300) === '5 min');
ok('sub-minute -> <1 min', formatDuration(10) === '<1 min');
ok('hours + minutes above 60', formatDuration(4500) === '1h 15m');
ok('exact hour has no dangling 0m', formatDuration(7200) === '2h');

console.log('estimateTravel (straight-line, no road network needed):');
const a = [0, 0], b = [0.1, 0]; // ~11.1km east
const walk = estimateTravel(a, b, { mode: 'walking' });
ok('walking uses the walking preset speed', close(walk.durationSeconds, (walk.distanceMeters / 1000 / TRAVEL_MODE_SPEEDS_KMH.walking) * 3600, 1));
ok('marked as straightLine', walk.straightLine === true);
const drive = estimateTravel(a, b, { mode: 'driving' });
ok('driving is faster than walking over the same distance', drive.durationSeconds < walk.durationSeconds);
const custom = estimateTravel(a, b, { speedKmh: 100 });
ok('explicit speedKmh overrides the mode preset', close(custom.durationSeconds, (custom.distanceMeters / 1000 / 100) * 3600, 1));

// ── Diamond network ──────────────────────────────────────────────
// Two ways from LEFT to RIGHT:
//   top:    LEFT -> TOP    -> RIGHT   (shorter distance, but a slow footway)
//   bottom: LEFT -> BOTTOM -> RIGHT   (longer distance, but a fast primary road)
// A distance-only router should prefer top; a time-weighted router must
// prefer bottom. This is the actual behaviour the feature exists to get right.
const LEFT = [0, 0], TOP = [0.05, 0.005], RIGHT = [0.1, 0], BOTTOM = [0.05, -0.02];

const diamond = {
  type: 'FeatureCollection',
  features: [
    { type: 'Feature', properties: { highway: 'footway' }, geometry: { type: 'LineString', coordinates: [LEFT, TOP] } },
    { type: 'Feature', properties: { highway: 'footway' }, geometry: { type: 'LineString', coordinates: [TOP, RIGHT] } },
    { type: 'Feature', properties: { highway: 'primary' }, geometry: { type: 'LineString', coordinates: [LEFT, BOTTOM] } },
    { type: 'Feature', properties: { highway: 'primary' }, geometry: { type: 'LineString', coordinates: [BOTTOM, RIGHT] } },
  ],
};

console.log('buildRoadGraph + shortestPath (diamond network):');
const graph = buildRoadGraph(diamond);
ok('4 distinct intersections become 4 nodes', graph.nodes.size === 4, String(graph.nodes.size));
ok('bidirectional edges: each node has >=1 adjacency', [...graph.adjacency.values()].every(e => e.length >= 1));

const distOnly = findRoute(graph, LEFT, RIGHT, { weight: 'distance' });
const timeOptimal = findRoute(graph, LEFT, RIGHT, { weight: 'time' });
ok('distance-weighted picks the geometrically shorter (top/footway) path',
  distOnly.path.some(([lng, lat]) => lng === TOP[0] && lat === TOP[1]));
ok('time-weighted picks the faster (bottom/primary) path despite being longer',
  timeOptimal.path.some(([lng, lat]) => lng === BOTTOM[0] && lat === BOTTOM[1]));
ok('time-weighted route has a shorter duration than the distance-weighted one',
  timeOptimal.durationSeconds < distOnly.durationSeconds,
  `time-opt=${timeOptimal.durationSeconds} dist-opt=${distOnly.durationSeconds}`);
ok('time-weighted route is geometrically longer (the tradeoff the test is for)',
  timeOptimal.distanceMeters > distOnly.distanceMeters);

const path1 = findRoute(diamond, LEFT, RIGHT); // raw GeoJSON convenience path
ok('findRoute also accepts raw GeoJSON directly', path1 !== null && path1.distanceMeters > 0);

console.log('nearestNode / snapping:');
const near = nearestNode(graph, [0.0001, 0.0001]);
ok('snaps to LEFT when very close to it', close(near.coord[0], LEFT[0], 1e-6) && close(near.coord[1], LEFT[1], 1e-6));
ok('snap distance is small for a point right on the network', near.distanceMeters < 50);
const empty = buildRoadGraph({ type: 'FeatureCollection', features: [] });
ok('nearestNode on an empty graph returns null', nearestNode(empty, [0, 0]) === null);

console.log('unreachable / out-of-range:');
const farAway = findRoute(graph, [50, 50], [51, 51]);
ok('route far from any road returns null (maxSnapMeters default)', farAway === null);
const disconnected = {
  type: 'FeatureCollection',
  features: [
    { type: 'Feature', properties: { highway: 'residential' }, geometry: { type: 'LineString', coordinates: [[0, 0], [0, 0.01]] } },
    { type: 'Feature', properties: { highway: 'residential' }, geometry: { type: 'LineString', coordinates: [[5, 5], [5, 5.01]] } },
  ],
};
ok('two disconnected components -> no path found', findRoute(disconnected, [0, 0], [5, 5]) === null);

console.log('oneway handling:');
const oneway = {
  type: 'FeatureCollection',
  features: [{
    type: 'Feature', properties: { highway: 'primary', oneway: 'yes' },
    geometry: { type: 'LineString', coordinates: [[0, 0], [0, 0.01]] },
  }],
};
const owGraph = buildRoadGraph(oneway);
const forward = findRoute(owGraph, [0, 0], [0, 0.01]);
const backward = findRoute(owGraph, [0, 0.01], [0, 0]);
ok('oneway is traversable forward', forward !== null);
ok('oneway is NOT traversable backward', backward === null);

console.log('unknown highway class falls back to a default speed:');
const weirdTag = {
  type: 'FeatureCollection',
  features: [{
    type: 'Feature', properties: { highway: 'some_future_osm_tag' },
    geometry: { type: 'LineString', coordinates: [[0, 0], [0, 0.01]] },
  }],
};
const weirdRoute = findRoute(weirdTag, [0, 0], [0, 0.01]);
ok('unrecognised highway tag still produces a finite route', weirdRoute && Number.isFinite(weirdRoute.durationSeconds));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
