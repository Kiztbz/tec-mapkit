/**
 * Talks to the save-to-disk endpoints in vite.config.js. Dev-server-only —
 * see that file's docstring for why this can't reach anywhere in production.
 */

async function get(key) {
  const res = await fetch(`/api/${key}`);
  if (!res.ok) throw new Error(`GET /api/${key} failed: ${res.status}`);
  return res.json();
}

async function put(key, value) {
  const res = await fetch(`/api/${key}`, {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(value),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || `PUT /api/${key} failed: ${res.status}`);
  }
  return res.json();
}

export const loadDistricts = () => get('districts');
export const saveDistricts = (fc) => put('districts', fc);
export const loadBusinesses = () => get('businesses');
export const saveBusinesses = (list) => put('businesses', list);
