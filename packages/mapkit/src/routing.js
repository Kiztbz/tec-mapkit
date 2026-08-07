import { haversineDistance } from './geo.js';

/**
 * Distance/time routing over a road network built from plain GeoJSON —
 * the same basemap extract `createMapStyle()` already renders. No tiles,
 * no external routing service: a graph is built from LineString features
 * carrying a `highway` tag, and shortest paths are found with Dijkstra,
 * weighted by either distance or an estimated travel time per road class.
 *
 * This is an estimate, not a turn-by-turn router: no turn restrictions,
 * traffic, or elevation. It answers "how far / how long, roughly, along
 * actual roads" — a meaningfully better answer than a straight line, at
 * the cost of needing the road geometry.
 */

/** Assumed free-flow speed per OSM `highway` class, km/h. */
export const ROAD_SPEEDS_KMH = {
  motorway: 80, motorway_link: 50,
  trunk: 70, trunk_link: 40,
  primary: 50, primary_link: 35,
  secondary: 45, secondary_link: 30,
  tertiary: 35, tertiary_link: 25,
  unclassified: 25, residential: 25, living_street: 15,
  service: 15, track: 12,
  pedestrian: 5, footway: 5, path: 5, steps: 3, cycleway: 15,
};
const DEFAULT_ROAD_SPEED_KMH = 20;

/** Flat speed presets for a straight-line estimate, km/h. */
export const TRAVEL_MODE_SPEEDS_KMH = {
  walking: 5,
  cycling: 15,
  driving: 30, // mixed urban average, not open-road
  transit: 22,
};

/**
 * Straight-line distance/duration between two points — always available,
 * no road network required. Use this for a quick estimate or as a fallback
 * when `findRoute()` returns null (points not reachable on the network).
 *
 * @param {[number,number]} from
 * @param {[number,number]} to
 * @param {object} [opts]
 * @param {keyof TRAVEL_MODE_SPEEDS_KMH} [opts.mode='driving']
 * @param {number} [opts.speedKmh] overrides the mode preset
 */
export function estimateTravel(from, to, opts = {}) {
  const { mode = 'driving', speedKmh = TRAVEL_MODE_SPEEDS_KMH[mode] ?? TRAVEL_MODE_SPEEDS_KMH.driving } = opts;
  const distanceMeters = haversineDistance(from, to);
  const durationSeconds = (distanceMeters / 1000 / speedKmh) * 3600;
  return { distanceMeters, durationSeconds, mode, straightLine: true };
}

const key = ([lng, lat]) => `${lng.toFixed(6)},${lat.toFixed(6)}`;

/**
 * Build a routable graph from GeoJSON road geometry.
 *
 * Only LineString/MultiLineString features with a truthy `highway` property
 * are used, matching a standard OSM road extract. Two coordinates that round
 * to the same ~11cm cell are treated as the same intersection.
 *
 * Building this is the expensive step for a large extract — do it once and
 * reuse the graph for many `findRoute()` calls, rather than passing raw
 * GeoJSON to `findRoute()` on every query.
 *
 * @param {object} geojson FeatureCollection
 * @param {object} [opts]
 * @param {Record<string,number>} [opts.speeds] overrides for ROAD_SPEEDS_KMH
 * @param {(feature: object) => boolean} [opts.filter] extra feature filter
 */
export function buildRoadGraph(geojson, opts = {}) {
  const speeds = { ...ROAD_SPEEDS_KMH, ...opts.speeds };
  const filter = opts.filter || (() => true);

  const nodes = new Map();   // key -> [lng, lat]
  const adjacency = new Map(); // key -> [{ to, distanceM, timeS }]
  const cellIndex = new Map(); // gridCellKey -> Set(nodeKey)
  const CELL_DEG = 0.01; // ~1.1km cells — coarse but fine for nearest-node snapping

  const ensureNode = (coord) => {
    const k = key(coord);
    if (!nodes.has(k)) {
      nodes.set(k, coord);
      adjacency.set(k, []);
      const cell = cellKeyFor(coord, CELL_DEG);
      if (!cellIndex.has(cell)) cellIndex.set(cell, new Set());
      cellIndex.get(cell).add(k);
    }
    return k;
  };

  const addEdge = (aKey, bKey, distanceM, timeS, oneway) => {
    adjacency.get(aKey).push({ to: bKey, distanceM, timeS });
    if (!oneway) adjacency.get(bKey).push({ to: aKey, distanceM, timeS });
  };

  const lines = [];
  for (const f of geojson?.features ?? []) {
    if (!f?.properties?.highway || !filter(f)) continue;
    const g = f.geometry;
    if (g?.type === 'LineString') lines.push([g.coordinates, f.properties]);
    else if (g?.type === 'MultiLineString') g.coordinates.forEach(c => lines.push([c, f.properties]));
  }

  for (const [coords, props] of lines) {
    const speedKmh = speeds[props.highway] ?? DEFAULT_ROAD_SPEED_KMH;
    const oneway = props.oneway === 'yes' || props.oneway === '1' || props.oneway === true;
    for (let i = 1; i < coords.length; i++) {
      const a = coords[i - 1], b = coords[i];
      const dist = haversineDistance(a, b);
      if (dist === 0) continue;
      const timeS = (dist / 1000 / speedKmh) * 3600;
      addEdge(ensureNode(a), ensureNode(b), dist, timeS, oneway);
    }
  }

  return { nodes, adjacency, cellIndex, cellDeg: CELL_DEG };
}

function cellKeyFor([lng, lat], size) {
  return `${Math.floor(lng / size)}:${Math.floor(lat / size)}`;
}

/**
 * Nearest graph node to an arbitrary point, searching outward in a ring of
 * grid cells so it stays fast on large graphs instead of scanning every node.
 * @returns {{ id: string, coord: [number,number], distanceMeters: number } | null}
 */
export function nearestNode(graph, point) {
  if (!graph.nodes.size) return null;
  const { cellDeg, cellIndex } = graph;
  const cx = Math.floor(point[0] / cellDeg);
  const cy = Math.floor(point[1] / cellDeg);

  let best = null;
  let foundAtRing = -1;
  const MAX_RING = 60; // ~66km at cellDeg=0.01 — generous bound for a sparse/empty graph

  for (let ring = 0; ring <= MAX_RING; ring++) {
    // A node in the very next ring can still be geometrically closer than
    // one found in this ring (it may sit just across a cell boundary), so
    // search exactly one ring past the first hit before stopping.
    if (foundAtRing >= 0 && ring > foundAtRing + 1) break;

    for (let dx = -ring; dx <= ring; dx++) {
      for (let dy = -ring; dy <= ring; dy++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== ring) continue; // ring perimeter only
        const bucket = cellIndex.get(`${cx + dx}:${cy + dy}`);
        if (!bucket) continue;
        for (const nodeKey of bucket) {
          const coord = graph.nodes.get(nodeKey);
          const d = haversineDistance(point, coord);
          if (!best || d < best.distanceMeters) best = { id: nodeKey, coord, distanceMeters: d };
        }
      }
    }
    if (best && foundAtRing < 0) foundAtRing = ring;
  }
  return best;
}

/** Binary min-heap keyed by a numeric priority. */
class MinHeap {
  constructor() { this.items = []; }
  get size() { return this.items.length; }
  push(priority, value) {
    this.items.push([priority, value]);
    let i = this.items.length - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (this.items[parent][0] <= this.items[i][0]) break;
      [this.items[parent], this.items[i]] = [this.items[i], this.items[parent]];
      i = parent;
    }
  }
  pop() {
    const top = this.items[0];
    const last = this.items.pop();
    if (this.items.length) {
      this.items[0] = last;
      let i = 0;
      for (;;) {
        const l = i * 2 + 1, r = i * 2 + 2;
        let smallest = i;
        if (l < this.items.length && this.items[l][0] < this.items[smallest][0]) smallest = l;
        if (r < this.items.length && this.items[r][0] < this.items[smallest][0]) smallest = r;
        if (smallest === i) break;
        [this.items[smallest], this.items[i]] = [this.items[i], this.items[smallest]];
        i = smallest;
      }
    }
    return top?.[1];
  }
}

/**
 * Dijkstra shortest path between two graph nodes.
 * @param {'time'|'distance'} [weight='time']
 * @returns {{ nodeIds: string[], distanceMeters: number, durationSeconds: number } | null}
 */
export function shortestPath(graph, fromId, toId, { weight = 'time' } = {}) {
  if (!graph.nodes.has(fromId) || !graph.nodes.has(toId)) return null;
  if (fromId === toId) return { nodeIds: [fromId], distanceMeters: 0, durationSeconds: 0 };

  const dist = new Map([[fromId, 0]]);
  const prev = new Map();
  const visited = new Set();
  const heap = new MinHeap();
  heap.push(0, fromId);

  while (heap.size) {
    const u = heap.pop();
    if (visited.has(u)) continue;
    visited.add(u);
    if (u === toId) break;

    for (const edge of graph.adjacency.get(u) ?? []) {
      if (visited.has(edge.to)) continue;
      const cost = weight === 'distance' ? edge.distanceM : edge.timeS;
      const next = (dist.get(u) ?? Infinity) + cost;
      if (next < (dist.get(edge.to) ?? Infinity)) {
        dist.set(edge.to, next);
        prev.set(edge.to, u);
        heap.push(next, edge.to);
      }
    }
  }

  if (!dist.has(toId)) return null;

  const nodeIds = [toId];
  let cur = toId;
  while (cur !== fromId) {
    cur = prev.get(cur);
    if (cur === undefined) return null;
    nodeIds.push(cur);
  }
  nodeIds.reverse();

  let distanceMeters = 0, durationSeconds = 0;
  for (let i = 1; i < nodeIds.length; i++) {
    const edge = graph.adjacency.get(nodeIds[i - 1]).find(e => e.to === nodeIds[i]);
    distanceMeters += edge.distanceM;
    durationSeconds += edge.timeS;
  }
  return { nodeIds, distanceMeters, durationSeconds };
}

/**
 * High-level distance/time between two arbitrary points along the road
 * network. Snaps each point to its nearest graph node, so the result
 * includes how far off the network each endpoint actually was.
 *
 * Pass a pre-built graph (from `buildRoadGraph()`) for repeated queries;
 * passing raw GeoJSON here rebuilds the graph on every call.
 *
 * @param {object} graphOrGeoJson
 * @param {[number,number]} from
 * @param {[number,number]} to
 * @param {object} [opts]
 * @param {'time'|'distance'} [opts.weight='time']
 * @param {number} [opts.maxSnapMeters=500] reject a route if either endpoint
 *   is farther than this from the network — a large gap usually means the
 *   point isn't actually near a mapped road.
 * @returns {{
 *   distanceMeters: number, durationSeconds: number,
 *   path: [number,number][], snappedFrom: object, snappedTo: object,
 * } | null} null if unreachable or too far from the network.
 */
export function findRoute(graphOrGeoJson, from, to, opts = {}) {
  const { weight = 'time', maxSnapMeters = 500 } = opts;
  const graph = graphOrGeoJson?.nodes instanceof Map ? graphOrGeoJson : buildRoadGraph(graphOrGeoJson);

  const snappedFrom = nearestNode(graph, from);
  const snappedTo = nearestNode(graph, to);
  if (!snappedFrom || !snappedTo) return null;
  if (snappedFrom.distanceMeters > maxSnapMeters || snappedTo.distanceMeters > maxSnapMeters) return null;

  const result = shortestPath(graph, snappedFrom.id, snappedTo.id, { weight });
  if (!result) return null;

  return {
    distanceMeters: result.distanceMeters,
    durationSeconds: result.durationSeconds,
    path: result.nodeIds.map(id => graph.nodes.get(id)),
    snappedFrom,
    snappedTo,
  };
}
