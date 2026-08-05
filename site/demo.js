/**
 * Live demo — loads tec-mapkit from public npm via esm.sh, no bundler required.
 * Kept small on purpose: the point is to prove the library works end-to-end
 * from a fresh install, and let visitors click two pins to see real routing.
 */
import maplibregl from 'https://esm.sh/maplibre-gl@4.7.1';
import { MapEngine, formatDistance, formatDuration } from 'https://esm.sh/tec-mapkit@1.0.0?deps=maplibre-gl@4.7.1';

const mapEl = document.getElementById('map');
const routePanel = document.getElementById('route-panel');
const errorEl = document.getElementById('demo-error');

function showError(msg) {
  if (!errorEl) return;
  errorEl.hidden = false;
  const detail = errorEl.querySelector('.dim');
  if (detail) detail.textContent = msg;
  // eslint-disable-next-line no-console
  console.error('[tec-mapkit demo]', msg);
}

// Pick coordinates that sit on the grid the basemap defines. See gen-basemap.mjs:
// origin [0, 51.5], cell 0.0016, 6×6 grid — nodes live at every intersection.
const CELL = 0.0016;
const O = [0, 51.5];
const at = (col, row) => [O[0] + col * CELL, O[1] + row * CELL];

const SAMPLE_MARKERS = [
  { id: 'r1', ...toObj(at(1, 5)), label: 'Neon Diner',       category: 'Restaurant' },
  { id: 'r2', ...toObj(at(3, 4)), label: 'Sunset Grill',     category: 'Restaurant' },
  { id: 'r3', ...toObj(at(5, 2)), label: 'Corner Kitchen',   category: 'Restaurant' },
  { id: 'r4', ...toObj(at(2, 1)), label: 'Late Night Ramen', category: 'Restaurant' },
  { id: 'c1', ...toObj(at(0, 3)), label: 'Aqua Cafe',        category: 'Cafe' },
  { id: 'c2', ...toObj(at(4, 5)), label: 'Espresso Bar',     category: 'Cafe' },
  { id: 'c3', ...toObj(at(3, 0)), label: 'Third Wave',       category: 'Cafe' },
  { id: 's1', ...toObj(at(1, 2)), label: 'Corner Store',     category: 'Shop' },
  { id: 's2', ...toObj(at(5, 4)), label: 'Grocer',           category: 'Shop' },
];

function toObj([lng, lat]) { return { lng, lat }; }

async function boot() {
  let basemap;
  try {
    const res = await fetch('./demo-basemap.geojson');
    if (!res.ok) throw new Error(`basemap HTTP ${res.status}`);
    basemap = await res.json();
  } catch (err) {
    showError('Basemap failed to load — this can happen when viewing the file directly (file://). Serve it over http.');
    return;
  }

  const engine = new MapEngine({
    container: mapEl,
    maplibregl,
    basemap,                                           // parsed GeoJSON — MapLibre accepts either
    // Explicitly disable the OSM default: the basemap here is synthetic,
    // not OSM-derived, so an OSM credit would be misleading.
    attribution: 'Synthetic demo geometry · <a href="https://www.npmjs.com/package/tec-mapkit" target="_blank" rel="noopener">tec-mapkit</a>',
    center: [O[0] + 3 * CELL, O[1] + 3 * CELL],
    zoom: 15.2,
    minZoom: 14,
    maxZoom: 18,
    categoryColors: {
      Restaurant: '#FF2E88',
      Cafe: '#2DE2E6',
      Shop: '#FF8A3D',
    },
    categorySymbols: {
      Restaurant: 'R',
      Cafe: 'C',
      Shop: 'S',
    },
  });

  try {
    await engine.mount();
  } catch (err) {
    showError('The MapLibre canvas failed to initialize. Details in the console.');
    return;
  }

  engine.setMarkers(SAMPLE_MARKERS);
  engine.setRoadNetwork(basemap);

  // Click-to-route interaction. First click picks the origin; second click
  // finishes the route. Third click starts over.
  let pending = null;

  engine.on('marker:click', (m) => {
    if (!pending) {
      pending = m;
      engine.setActiveMarker(m.id);
      showRouteMessage(`Now click a second pin to route from "${m.label}"`);
      return;
    }
    if (pending.id === m.id) {
      // clicked the same pin twice — treat as reset
      pending = null;
      engine.setActiveMarker(null);
      hideRoute();
      return;
    }
    const from = pending;
    const to = m;
    pending = null;
    engine.setActiveMarker(null);

    let result;
    try {
      result = engine.route(from.lngLat, to.lngLat, { weight: 'time' });
    } catch (err) {
      showError('Routing failed. See console.');
      return;
    }
    if (!result) {
      showRouteMessage(`No route from "${from.label}" to "${to.label}" — points too far from the road network.`);
      return;
    }
    showRoute(from, to, result);
    drawRoutePath(engine.map, result.path);
  });
}

function showRoute(from, to, result) {
  routePanel.hidden = false;
  routePanel.querySelector('.route-panel-inner').innerHTML = `
    <div class="label">Route</div>
    <div class="value" style="font-size:0.95rem;font-weight:700">${escape(from.label)} → ${escape(to.label)}</div>
    <div class="row" style="margin-top:6px">
      <div>
        <span class="label">Distance</span>
        <span class="value">${formatDistance(result.distanceMeters)}</span>
      </div>
      <div>
        <span class="label">Time (driving)</span>
        <span class="value">${formatDuration(result.durationSeconds)}</span>
      </div>
    </div>
  `;
}

function showRouteMessage(msg) {
  routePanel.hidden = false;
  routePanel.querySelector('.route-panel-inner').innerHTML =
    `<div class="label">Demo</div><div style="font-size:0.9rem">${escape(msg)}</div>`;
}

function hideRoute() {
  routePanel.hidden = true;
  const map = window.__demoEngine?.map;
  if (map?.getSource('demo-route-line')) {
    map.getSource('demo-route-line').setData({ type: 'FeatureCollection', features: [] });
  }
}

function drawRoutePath(map, path) {
  const geo = {
    type: 'FeatureCollection',
    features: [{ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: path } }],
  };
  if (!map.getSource('demo-route-line')) {
    map.addSource('demo-route-line', { type: 'geojson', data: geo });
    map.addLayer({
      id: 'demo-route-line',
      type: 'line',
      source: 'demo-route-line',
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': '#FF2E88',
        'line-width': 4,
        'line-opacity': 0.9,
        'line-blur': 0.3,
      },
    });
  } else {
    map.getSource('demo-route-line').setData(geo);
  }
}

function escape(s) {
  return String(s).replace(/[&<>"']/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]));
}

boot().catch(err => showError(err.message || String(err)));
