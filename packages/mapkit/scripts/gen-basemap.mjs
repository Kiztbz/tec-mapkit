/**
 * Generate the bundled campus basemap — `src/campus/basemap.js`.
 *
 * Source: the real OSM extract this package's own product, TEC, already runs
 * in production (`../../../TEC/public/map.geojson` from here — that is,
 * sibling to the tec-mapkit repo itself, since mapkit was extracted out of
 * that monorepo). This is not generic sample data — it's the one map this
 * package exists to serve, so it ships as what a bare `<MapCanvas />` renders.
 *
 * The raw extract is Overpass Turbo output, pretty-printed with all ~170 OSM
 * property columns retained: 24 MB for 23k features. Only six of those
 * properties are ever read (by `style.js`'s layer filters and `routing.js`'s
 * graph builder — see KEEP_PROPS below), and two thirds of the features carry
 * none of them (mostly `building=*` polygons, which `createMapStyle()` has no
 * layer for — see its docstring).
 *
 * Three reductions run here, in order, and the first is by far the largest:
 *
 *  1. **Clip to CLIP_RADIUS around campus.** The source covers the whole Doon
 *     Valley — roughly 62 x 42 km of Dehradun, ~13k roads, of which only ~250
 *     are within 2 km of campus. Shipping a metro area to render a campus is
 *     what made this 5 MB, and it dominated first paint. Features are clipped
 *     geometrically, not merely filtered, so a highway crossing the boundary
 *     contributes only the part inside it.
 *  2. **Douglas-Peucker simplification** at SIMPLIFY_TOLERANCE. OSM road
 *     geometry carries far more vertices than a ~1 m-per-pixel render can
 *     show.
 *  3. **Coordinate rounding** to 5 decimals (~1.1 m — under a pixel at any
 *     zoom this style is legible at, and already coarser than typical consumer
 *     GPS accuracy).
 *
 * Together: 24 MB source -> ~300 KB of GeoJSON.
 *
 * CLIP_RADIUS is the coverage/size dial. Widening it re-includes city geometry
 * and grows the bundle roughly with its square; CAMPUS_VIEW's `maxBounds` in
 * src/campus.js is derived from the same number, so panning can never reach
 * past where the data stops.
 *
 * Districts and businesses are a separate, hand-curated layer — see
 * gen-overlays.mjs. Only road/landuse/water geometry, derived from OSM, lives
 * here.
 *
 *   node scripts/gen-basemap.mjs [mapPath]
 *   # defaults to ../../../TEC/public/map.geojson
 */
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

const mapPath = resolve(root, process.argv[2] ?? '../../../TEC/public/map.geojson');

/** Decimal places kept. 5 ≈ 1.1 m. */
const PRECISION = 5;

/** Campus centre — the clip origin. Kept in sync with CAMPUS_VIEW.center. */
const CAMPUS_CENTRE = [77.9620, 30.4020];

/**
 * Half-width of the shipped coverage box, in degrees. 0.05° ≈ 5.5 km, so the
 * map covers roughly 11 x 11 km centred on campus. See the header note: this
 * is the size dial, and CAMPUS_VIEW.maxBounds is derived from it.
 */
const CLIP_RADIUS = 0.05;

/**
 * Douglas-Peucker tolerance in degrees. 5e-5 ≈ 5.5 m — below the point where
 * removing a vertex is visible at this style's maximum zoom, but enough to
 * halve the vertex count on OSM's densely-sampled road geometry.
 */
const SIMPLIFY_TOLERANCE = 5e-5;

const BOX = {
  west: CAMPUS_CENTRE[0] - CLIP_RADIUS,
  east: CAMPUS_CENTRE[0] + CLIP_RADIUS,
  south: CAMPUS_CENTRE[1] - CLIP_RADIUS,
  north: CAMPUS_CENTRE[1] + CLIP_RADIUS,
};

const inside = ([lng, lat]) =>
  lng >= BOX.west && lng <= BOX.east && lat >= BOX.south && lat <= BOX.north;

/**
 * Split a line at the clip boundary, keeping the runs that fall inside.
 *
 * One boundary point is carried over on each side of a crossing so a road
 * still reaches the edge of the map instead of stopping short of it — without
 * that, every clipped road visibly retreats from the border. Interpolating the
 * exact intersection would be tidier; at 5-decimal precision the difference is
 * under a pixel, and this keeps the vertices on real OSM positions.
 */
function clipLine(coords) {
  const runs = [];
  let run = null;
  for (let i = 0; i < coords.length; i++) {
    if (inside(coords[i])) {
      if (!run) {
        run = [];
        if (i > 0) run.push(coords[i - 1]);   // reach back to the boundary
      }
      run.push(coords[i]);
    } else if (run) {
      run.push(coords[i]);                    // reach out to the boundary
      runs.push(run);
      run = null;
    }
  }
  if (run) runs.push(run);
  return runs.filter(r => r.length >= 2);
}

/** Perpendicular distance from p to the segment a-b, in degrees. */
function perpendicular(p, a, b) {
  const [x, y] = p, [x1, y1] = a, [x2, y2] = b;
  const dx = x2 - x1, dy = y2 - y1;
  if (dx === 0 && dy === 0) return Math.hypot(x - x1, y - y1);
  const t = ((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy);
  const cx = x1 + t * dx, cy = y1 + t * dy;
  return Math.hypot(x - cx, y - cy);
}

/** Douglas-Peucker. Iterative rather than recursive — some OSM ways run to
 *  thousands of vertices, deep enough to blow the stack on a naive recursion. */
function douglasPeucker(points, tolerance) {
  if (points.length < 3) return points;
  const keep = new Uint8Array(points.length);
  keep[0] = keep[points.length - 1] = 1;

  const stack = [[0, points.length - 1]];
  while (stack.length) {
    const [first, last] = stack.pop();
    let maxDist = 0, index = 0;
    for (let i = first + 1; i < last; i++) {
      const d = perpendicular(points[i], points[first], points[last]);
      if (d > maxDist) { maxDist = d; index = i; }
    }
    if (maxDist > tolerance) {
      keep[index] = 1;
      stack.push([first, index], [index, last]);
    }
  }
  return points.filter((_, i) => keep[i]);
}

/** Simplify a closed ring, backing off if simplification would degenerate it. */
function simplifyRing(ring, tolerance) {
  const simplified = douglasPeucker(ring, tolerance);
  if (simplified.length >= 4) {
    // Douglas-Peucker preserves endpoints, so a ring that came in closed
    // stays closed — but re-assert it rather than trust that.
    const [fx, fy] = simplified[0];
    const [lx, ly] = simplified[simplified.length - 1];
    if (fx !== lx || fy !== ly) simplified.push(simplified[0]);
    return simplified;
  }
  return ring;
}

/** Properties `style.js` filters on or `routing.js` reads. Everything else —
 *  addresses, phone numbers, wikidata ids, `building` — is discarded. */
const KEEP_PROPS = ['landuse', 'natural', 'leisure', 'waterway', 'highway', 'oneway'];
const RELEVANT_TAGS = ['landuse', 'natural', 'leisure', 'waterway', 'highway'];

const round = (n) => Number(n.toFixed(PRECISION));

/** Round a coordinate list and collapse the duplicate points rounding creates. */
function dedupe(coords) {
  const out = [];
  for (const [lng, lat] of coords) {
    const p = [round(lng), round(lat)];
    const prev = out[out.length - 1];
    if (prev && prev[0] === p[0] && prev[1] === p[1]) continue;
    out.push(p);
  }
  return out;
}

/**
 * Lines: clip to the box and round. Simplification deliberately does NOT
 * happen here — see simplifyPreservingJunctions() below for why it has to
 * wait until every feature has been read.
 */
function reduceLines(lines) {
  const out = [];
  for (const line of lines) {
    for (const run of clipLine(line)) {
      const c = dedupe(run);
      if (c.length >= 2) out.push(c);
    }
  }
  return out;
}

/**
 * Areas are clamped to the box, not split at it.
 *
 * Splitting a filled polygon at the boundary needs real polygon clipping and
 * gets the closure wrong when a ring leaves and re-enters. Clamping every
 * vertex into the box instead keeps the ring closed and valid by
 * construction, and an area that runs off the map simply fills to the map's
 * edge — which is what it should look like, and the camera can't pan past
 * that edge anyway (CAMPUS_VIEW.maxBounds is this same box).
 *
 * Keeping them whole was the obvious alternative and the wrong one: a single
 * forest polygon reached 11 km past the coverage, carrying geometry nothing
 * can ever display.
 */
function clampToBox([lng, lat]) {
  return [
    Math.min(Math.max(lng, BOX.west), BOX.east),
    Math.min(Math.max(lat, BOX.south), BOX.north),
  ];
}

function reducePolygon(rings) {
  if (!rings.some(ring => ring.some(inside))) return null;
  const out = rings
    .map((ring) => {
      // Clamp first: simplifying afterwards collapses the runs of identical
      // points that clamping creates along each edge.
      const clamped = simplifyRing(ring.map(clampToBox), SIMPLIFY_TOLERANCE);
      const rounded = dedupe(clamped);
      // dedupe() drops the repeated closing point when it matches its
      // predecessor, so re-close explicitly.
      if (rounded.length >= 3) {
        const [fx, fy] = rounded[0];
        const [lx, ly] = rounded[rounded.length - 1];
        if (fx !== lx || fy !== ly) rounded.push([fx, fy]);
      }
      return rounded;
    })
    .filter(r => r.length >= 4);
  return out.length ? out : null;
}

function simplifyGeometry(geometry) {
  switch (geometry.type) {
    case 'LineString': {
      const lines = reduceLines([geometry.coordinates]);
      if (!lines.length) return null;
      // A line crossing the boundary twice comes back as several runs.
      return lines.length === 1
        ? { type: 'LineString', coordinates: lines[0] }
        : { type: 'MultiLineString', coordinates: lines };
    }
    case 'MultiLineString': {
      const lines = reduceLines(geometry.coordinates);
      return lines.length ? { type: 'MultiLineString', coordinates: lines } : null;
    }
    case 'Polygon': {
      const rings = reducePolygon(geometry.coordinates);
      return rings ? { type: 'Polygon', coordinates: rings } : null;
    }
    case 'MultiPolygon': {
      const polys = geometry.coordinates.map(reducePolygon).filter(Boolean);
      return polys.length ? { type: 'MultiPolygon', coordinates: polys } : null;
    }
    default:
      // Points aren't rendered by any basemap layer — see style.js.
      return null;
  }
}

/* ── junction-preserving simplification ───────────────────────────
 *
 * routing.js keys graph nodes on the coordinate itself (`lng,lat` to 6dp), so
 * two ways are connected if and only if they share an exact vertex. Plain
 * Douglas-Peucker is free to drop any interior vertex — including the one
 * where a side street meets a main road, which is interior to the main road
 * and an endpoint of only the side street.
 *
 * Simplifying each way in isolation therefore silently severs intersections:
 * the map still looks right, every road is still drawn, and routing quietly
 * stops working. Measured on this extract, naive simplification shattered the
 * network into 993 disconnected components (largest: 659 of 5559 nodes) and
 * every cross-campus route returned null.
 *
 * The fix is to treat any vertex shared by two or more ways as immovable and
 * simplify only the spans between such vertices. Junction geometry is exactly
 * preserved; the long uneventful stretches in between — which is where the
 * vertices actually are — still collapse.
 */

/** Vertices shared by 2+ line features. Immovable — they are the topology. */
function findJunctions(lineFeatures) {
  const seen = new Map();   // "lng,lat" -> first feature index that used it
  const shared = new Set();
  lineFeatures.forEach((lines, featureIndex) => {
    for (const line of lines) {
      for (const [lng, lat] of line) {
        const k = `${lng},${lat}`;
        const owner = seen.get(k);
        if (owner === undefined) seen.set(k, featureIndex);
        else if (owner !== featureIndex) shared.add(k);
      }
    }
  });
  return shared;
}

/** Douglas-Peucker applied span-by-span between immovable vertices. */
function simplifyPreservingJunctions(line, junctions, tolerance) {
  // Endpoints are already immovable to DP; junctions add the interior ones.
  const anchors = [0];
  for (let i = 1; i < line.length - 1; i++) {
    if (junctions.has(`${line[i][0]},${line[i][1]}`)) anchors.push(i);
  }
  anchors.push(line.length - 1);
  if (anchors.length === 2) return douglasPeucker(line, tolerance);

  const out = [];
  for (let a = 0; a < anchors.length - 1; a++) {
    const span = douglasPeucker(line.slice(anchors[a], anchors[a + 1] + 1), tolerance);
    // Drop the shared vertex between consecutive spans.
    out.push(...(a === 0 ? span : span.slice(1)));
  }
  return out;
}

let rawMap;
try {
  rawMap = await readFile(mapPath, 'utf8');
} catch (cause) {
  console.error(
    `Source not found: ${mapPath}\n` +
    'Pass an explicit path: node scripts/gen-basemap.mjs <map.geojson>',
  );
  console.error(cause.message);
  process.exit(1);
}

const map = JSON.parse(rawMap);

/* Pass 1 — select, clip and round. No simplification yet: junctions can't be
 * identified until every way has been read, and simplifying before that is
 * what breaks the routing graph (see simplifyPreservingJunctions). */
const staged = [];
for (const f of map.features) {
  const props = f.properties ?? {};
  if (!RELEVANT_TAGS.some(k => k in props)) continue;

  const geometry = simplifyGeometry(f.geometry);
  if (!geometry) continue;

  const properties = {};
  for (const k of KEEP_PROPS) if (k in props) properties[k] = props[k];

  staged.push({ type: 'Feature', properties, geometry });
}

/* Pass 2 — simplify lines, holding every shared vertex in place. */
const lineOf = (g) =>
  g.type === 'LineString' ? [g.coordinates]
    : g.type === 'MultiLineString' ? g.coordinates
      : null;

const junctions = findJunctions(staged.map(f => lineOf(f.geometry)).filter(Boolean));

const features = [];
for (const f of staged) {
  const lines = lineOf(f.geometry);
  if (!lines) { features.push(f); continue; }   // polygons simplified in pass 1

  const simplified = lines
    .map(l => simplifyPreservingJunctions(l, junctions, SIMPLIFY_TOLERANCE))
    .filter(l => l.length >= 2);
  if (!simplified.length) continue;

  features.push({
    ...f,
    geometry: simplified.length === 1
      ? { type: 'LineString', coordinates: simplified[0] }
      : { type: 'MultiLineString', coordinates: simplified },
  });
}

const basemapJson = JSON.stringify({ type: 'FeatureCollection', features });

const basemapOut = `/**
 * GENERATED FILE — do not edit. Run \`node scripts/gen-basemap.mjs\` instead.
 *
 * TEC's own campus OSM extract: clipped to ±${CLIP_RADIUS}° around campus,
 * Douglas-Peucker simplified at ${SIMPLIFY_TOLERANCE}°, reduced to the properties
 * style.js/routing.js read, at ${PRECISION}-decimal coordinates. Source:
 * OpenStreetMap via Overpass Turbo, ODbL — see OSM_ATTRIBUTION in style.js.
 */
export const CAMPUS_BASEMAP = /* @__PURE__ */ JSON.parse(
  ${JSON.stringify(basemapJson)},
);

/** The box the geometry was clipped to. CAMPUS_VIEW.maxBounds is built from
 *  this, so the camera can't pan past where the data stops. */
export const CAMPUS_BOUNDS = /* @__PURE__ */ Object.freeze([
  [${BOX.west.toFixed(4)}, ${BOX.south.toFixed(4)}],
  [${BOX.east.toFixed(4)}, ${BOX.north.toFixed(4)}],
]);
`;

await mkdir(resolve(root, 'src/campus'), { recursive: true });
await writeFile(resolve(root, 'src/campus/basemap.js'), basemapOut);

let vertices = 0;
for (const f of features) {
  const walk = (c) => (typeof c[0] === 'number' ? vertices++ : c.forEach(walk));
  walk(f.geometry.coordinates);
}

const kb = (n) => `${(n / 1024).toFixed(1)} KB`;
console.log(
  `campus basemap: ${features.length} of ${map.features.length} features kept ` +
  `(clipped to ±${CLIP_RADIUS}° around campus), ${vertices} vertices, ` +
  `${kb(basemapJson.length)} of GeoJSON (source ${kb(rawMap.length)})`,
);
