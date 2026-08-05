/**
 * Generate the demo basemap — a small synthetic city grid rendered by the
 * live-demo map on the landing page.
 *
 * Kept synthetic on purpose:
 *   - loads instantly (a real OSM extract of the same visible area is 20-50x
 *     larger for the same on-screen richness)
 *   - not OSM data, so the demo page needs no ODbL attribution
 *   - deterministic — the demo looks identical to every visitor
 *
 *   node gen-basemap.mjs > demo-basemap.geojson
 */
import { writeFileSync } from 'node:fs';

// Small area, ~1.1km × 1.1km — comfortable at zoom 15.
const ORIGIN = [0, 51.5];         // approximately central London latitude
const CELL = 0.0016;              // ~178m at this latitude
const COLS = 6, ROWS = 6;

const features = [];

const push = (geometry, properties) => features.push({ type: 'Feature', properties, geometry });

/* ── Vertical avenues (primary roads) ── */
for (let c = 0; c <= COLS; c++) {
  const lng = ORIGIN[0] + c * CELL;
  const highway = c === 2 || c === 4 ? 'primary' : 'residential';
  push(
    { type: 'LineString', coordinates: [[lng, ORIGIN[1]], [lng, ORIGIN[1] + ROWS * CELL]] },
    { highway, name: highway === 'primary' ? `Avenue ${c}` : `${c}th Street` },
  );
}

/* ── Horizontal streets ── */
for (let r = 0; r <= ROWS; r++) {
  const lat = ORIGIN[1] + r * CELL;
  const highway = r === 3 ? 'primary' : 'residential';
  push(
    { type: 'LineString', coordinates: [[ORIGIN[0], lat], [ORIGIN[0] + COLS * CELL, lat]] },
    { highway, name: highway === 'primary' ? 'Cross Boulevard' : `Row ${r}` },
  );
}

/* ── Blocks: residential fill (all cells except a few) ── */
for (let r = 0; r < ROWS; r++) {
  for (let c = 0; c < COLS; c++) {
    const w = ORIGIN[0] + c * CELL, s = ORIGIN[1] + r * CELL;
    const e = w + CELL, n = s + CELL;
    const pad = CELL * 0.08;
    const ring = [
      [w + pad, s + pad], [e - pad, s + pad], [e - pad, n - pad], [w + pad, n - pad], [w + pad, s + pad],
    ];

    /* Skip the ones that become parks or water — see below. */
    const isPark = (r === 1 && c === 3) || (r === 4 && c === 1);
    const isWater = r === 0 && c === 5;
    if (isPark || isWater) continue;

    push({ type: 'Polygon', coordinates: [ring] }, { landuse: 'residential' });
  }
}

/* ── A couple of parks ── */
for (const [r, c] of [[1, 3], [4, 1]]) {
  const w = ORIGIN[0] + c * CELL, s = ORIGIN[1] + r * CELL;
  const e = w + CELL, n = s + CELL;
  const pad = CELL * 0.05;
  const ring = [
    [w + pad, s + pad], [e - pad, s + pad], [e - pad, n - pad], [w + pad, n - pad], [w + pad, s + pad],
  ];
  push({ type: 'Polygon', coordinates: [ring] }, { landuse: 'park', name: `Park ${r}-${c}` });
}

/* ── One water feature ── */
{
  const r = 0, c = 5;
  const w = ORIGIN[0] + c * CELL, s = ORIGIN[1] + r * CELL;
  const e = w + CELL, n = s + CELL;
  const ring = [[w, s], [e, s], [e, n], [w, n], [w, s]];
  push({ type: 'Polygon', coordinates: [ring] }, { natural: 'water', name: 'Reservoir' });
}

process.stdout.write(JSON.stringify(
  { type: 'FeatureCollection', features },
  null,
  0,
));
