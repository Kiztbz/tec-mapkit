/**
 * Marker presentation helpers.
 *
 * Markers are an opt-in layer: an engine created without a `markers` array
 * registers the source and layers but renders nothing until you call
 * `setMarkers()`. Nothing here reaches out for data on its own.
 */

/** Deterministic colour for a category name, so palettes stay stable per label. */
/**
 * Pin colours, drawn from the Vale palette.
 *
 * A curated list rather than a hue derived from the hash: spreading hashes
 * across the whole colour wheel produces a rainbow of pins, and on a map this
 * dark and this green half of that wheel is either invisible or clashing.
 * Picking from a fixed set keeps pins deterministic *and* guarantees every
 * one of them belongs to the palette, which hoping a hue range behaves does
 * not.
 *
 * Ordered so adjacent hashes land on visibly different colours.
 */
const PIN_COLORS = [
  '#E8C979', // brass
  '#C77DC4', // wildflower
  '#8FBF6A', // moss
  '#CFE3E8', // mist
  '#D89A5C', // ember
  '#7FB0C4', // river
  '#C4707A', // rose quartz
  '#A99BD6', // dusk
];

export function categoryColor(category, overrides = {}) {
  if (overrides[category]) return overrides[category];
  let hash = 0;
  for (let i = 0; i < category.length; i++) {
    hash = ((hash << 5) - hash) + category.charCodeAt(i);
    hash |= 0;
  }
  return PIN_COLORS[Math.abs(hash) % PIN_COLORS.length];
}

/** Single-glyph badge for a category, used on the generated pin icon. */
export function categorySymbol(category, overrides = {}) {
  if (overrides[category]) return overrides[category];
  const lower = String(category).toLowerCase();
  const rules = [
    [['restaurant', 'food', 'cafe', 'dining'], 'R'],
    [['college', 'school', 'univ', 'campus'], 'C'],
    [['pg', 'hostel', 'hotel', 'stay'], 'P'],
    [['transit', 'bus', 'auto', 'metro', 'station'], 'T'],
    [['hospital', 'clinic', 'health'], '+'],
    [['bank', 'atm'], '$'],
    [['gym', 'fitness'], 'G'],
    [['shop', 'store', 'market'], 'S'],
    [['pharmacy', 'chemist'], 'Rx'],
    [['park', 'garden'], 'K'],
  ];
  for (const [needles, glyph] of rules) {
    if (needles.some(n => lower.includes(n))) return glyph;
  }
  return String(category).charAt(0).toUpperCase() || '?';
}

/**
 * Render a pin icon to ImageData for `map.addImage()`.
 * Canvas-generated so there are no sprite sheets to ship or host.
 */
export function createPinImage(color, glyph, size = 28) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const c = size / 2;
  const r = size / 2 - 3;

  ctx.beginPath(); ctx.arc(c, c, r + 3, 0, Math.PI * 2);
  ctx.fillStyle = color + '33'; ctx.fill();

  ctx.beginPath(); ctx.arc(c, c, r, 0, Math.PI * 2);
  ctx.fillStyle = color; ctx.fill();

  ctx.beginPath(); ctx.arc(c, c, r, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255,255,255,0.88)'; ctx.lineWidth = 2; ctx.stroke();

  ctx.fillStyle = '#fff';
  ctx.font = `bold ${Math.round(size * 0.38)}px Arial`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(0,0,0,0.5)';
  ctx.shadowBlur = 2;
  ctx.fillText(String(glyph).charAt(0), c, c + 1);

  return ctx.getImageData(0, 0, size, size);
}

/**
 * Normalise caller-supplied markers into a GeoJSON FeatureCollection.
 *
 * Accepts `{ id, lng, lat, label, category, color, ...meta }`. Anything not
 * recognised is preserved under `meta` and handed back on click events.
 */
export function markersToFeatureCollection(markers = [], opts = {}) {
  const { colors = {} } = opts;
  const features = [];

  markers.forEach((m, i) => {
    const lng = Number(m.lng ?? m.longitude);
    const lat = Number(m.lat ?? m.latitude);
    if (!Number.isFinite(lng) || !Number.isFinite(lat)) return;

    const category = m.category || 'default';
    const { id, lng: _l, lat: _a, longitude, latitude, label, category: _c, color, ...rest } = m;

    features.push({
      type: 'Feature',
      id: i,
      properties: {
        mid: String(id ?? i),
        label: label ?? m.name ?? '',
        category,
        color: color || categoryColor(category, colors),
        weight: Number(m.weight ?? 0),
        meta: JSON.stringify(rest ?? {}),
      },
      geometry: { type: 'Point', coordinates: [lng, lat] },
    });
  });

  return { type: 'FeatureCollection', features };
}

export const EMPTY_FC = { type: 'FeatureCollection', features: [] };
