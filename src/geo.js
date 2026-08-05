const EARTH_RADIUS_M = 6371008.8; // IUGG mean radius

/**
 * Great-circle distance between two [lng, lat] points, in metres.
 * Haversine — accurate to within ~0.3% of the ellipsoidal (Vincenty) result,
 * which is well inside GPS error for anything this library does with it.
 */
export function haversineDistance([lng1, lat1], [lng2, lat2]) {
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(a)));
}

/** Summed haversine distance along a [lng, lat][] polyline, in metres. */
export function pathLength(coords = []) {
  let total = 0;
  for (let i = 1; i < coords.length; i++) total += haversineDistance(coords[i - 1], coords[i]);
  return total;
}

/** Ray-cast point-in-polygon. `ring` is an array of [lng, lat] pairs. */
export function pointInPolygon([x, y], ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/**
 * First polygon feature containing the point.
 * Handles Polygon and MultiPolygon; inner rings (holes) are ignored.
 */
export function featureAtPoint(point, features = []) {
  for (const f of features) {
    const g = f?.geometry;
    if (!g) continue;
    if (g.type === 'Polygon' && pointInPolygon(point, g.coordinates[0])) return f;
    if (g.type === 'MultiPolygon' && g.coordinates.some(poly => pointInPolygon(point, poly[0]))) return f;
  }
  return null;
}

/** Bounding box [[w, s], [e, n]] padded by `pad` degrees. */
export function boundsOf(features = [], pad = 0) {
  let w = 180, s = 90, e = -180, n = -90;
  const visit = ([lng, lat]) => {
    if (lng < w) w = lng; if (lng > e) e = lng;
    if (lat < s) s = lat; if (lat > n) n = lat;
  };
  const walk = (coords) => {
    if (typeof coords[0] === 'number') visit(coords);
    else coords.forEach(walk);
  };
  features.forEach(f => f?.geometry?.coordinates && walk(f.geometry.coordinates));
  if (w > e || s > n) return null;
  return [[w - pad, s - pad], [e + pad, n + pad]];
}
