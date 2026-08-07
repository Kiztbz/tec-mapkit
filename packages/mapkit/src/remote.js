/**
 * Helpers for pointing mapkit at a hosted tec-mapkit-server.
 *
 * The server returns a complete MapLibre style spec, so a consumer app never
 * ships basemap data of its own — it just references a URL.
 */

const DEFAULT_BASE = 'https://maps.example.com';

/**
 * Build a style URL the map can load directly.
 *
 * The key travels as a query parameter because MapLibre fetches the style URL
 * itself and cannot attach headers. Use a *publishable* key (`mk_pk_…`) here
 * and restrict it to your domains server-side — same model as Mapbox/Google.
 * Never put a secret key (`mk_sk_…`) in client code.
 *
 * @param {object} opts
 * @param {string} opts.key       Publishable API key.
 * @param {string} [opts.baseUrl] Server origin.
 * @param {string} [opts.dataset] Dataset id (defaults to the key's default).
 * @param {string} [opts.palette] Palette name registered on the server.
 * @returns {string}
 */
export function styleUrl({ key, baseUrl = DEFAULT_BASE, dataset, palette } = {}) {
  if (!key) throw new Error('[mapkit] styleUrl requires a publishable `key`');
  const url = new URL('/v1/style', baseUrl);
  url.searchParams.set('key', key);
  if (dataset) url.searchParams.set('dataset', dataset);
  if (palette) url.searchParams.set('palette', palette);
  return url.toString();
}

/**
 * Fetch a dataset's zone polygons.
 * @returns {Promise<object>} GeoJSON FeatureCollection
 */
export async function fetchZones({ key, baseUrl = DEFAULT_BASE, dataset = 'default', signal } = {}) {
  if (!key) throw new Error('[mapkit] fetchZones requires a `key`');
  const url = new URL(`/v1/datasets/${encodeURIComponent(dataset)}/zones`, baseUrl);
  url.searchParams.set('key', key);
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error(`[mapkit] zones ${res.status}: ${await res.text().catch(() => '')}`);
  return res.json();
}

/**
 * Convenience wrapper: everything a `<MapCanvas>` needs to talk to a server.
 *
 * @example
 * const remote = mapkitRemote({ key: 'mk_pk_…', dataset: 'campus' });
 * <MapCanvas mapStyle={remote.mapStyle} />
 */
export function mapkitRemote({ key, baseUrl = DEFAULT_BASE, dataset, palette } = {}) {
  return {
    mapStyle: styleUrl({ key, baseUrl, dataset, palette }),
    zones: (signal) => fetchZones({ key, baseUrl, dataset, signal }),
  };
}
