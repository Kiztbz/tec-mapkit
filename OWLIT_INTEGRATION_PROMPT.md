# Owlit integration prompt — adding maps with tec-mapkit

Copy the block below into Owlit's coding agent. Fill in the bracketed values first —
see "How to fill in the values" underneath the block.

---

```
Add maps to this food ordering platform using tec-mapkit — a React map library
already published on public npm. Do NOT use Google Maps, Mapbox, Leaflet, or
react-map-gl, and do not write custom MapLibre setup code — tec-mapkit wraps all
of that.

VALUES TO FILL IN
  Map data URL          : [BASEMAP_URL]        e.g. /map.geojson  (see setup below)
  Roads data URL        : [ROADS_URL]          usually the same as basemap
  Delivery area center  : [CENTER_LNG_LAT]     e.g. [77.962, 30.402]
  Default zoom          : [ZOOM]               e.g. 14

SETUP — MAP DATA
tec-mapkit needs OpenStreetMap-shaped GeoJSON for the area you deliver to.
Two ways to get it, pick one:
  a) You were given a copy of map.geojson — put it at public/map.geojson and use
     '/map.geojson' as both BASEMAP_URL and ROADS_URL. Simplest option.
  b) Download an OSM extract for your delivery area from https://overpass-turbo.eu/
     using a query like `[out:json]; (way[highway](bbox); way[landuse](bbox);
     way[natural](bbox); node(w);); out geom;` — then save as public/map.geojson.

The extract will typically be 5-30MB. That's a one-time load, not per-request.

INSTALL
  npm install tec-mapkit maplibre-gl
  Then at your app entry point (main.jsx / App.jsx):
    import 'maplibre-gl/dist/maplibre-gl.css';

WHERE MAPS FIT IN A FOOD ORDERING APP
Three sensible integration points. Do #1 first; #2 and #3 build on it.

  1. Restaurant browse — map view of restaurants, with distance-to-user on each pin
  2. Restaurant detail page — small map showing that restaurant's location
  3. Delivery address picker — user drops a pin, we store lng/lat with the order

────────────────────────────────────────────────────────────────────────────
FEATURE 1 — RESTAURANT MAP VIEW

Create src/components/RestaurantMap.jsx. This shows every restaurant as a pin,
grouped by cuisine, with a floating card for the selected one:

  import { useState, useEffect, useRef } from 'react';
  import { MapCanvas } from 'tec-mapkit/react';
  import { formatDistance, formatDuration, estimateTravel } from 'tec-mapkit';

  const CENTER = [CENTER_LNG_LAT];

  export default function RestaurantMap({ restaurants, userLocation }) {
    const [selectedId, setSelectedId] = useState(null);
    const engineRef = useRef(null);

    // Restaurants -> markers. Anything extra (rating, delivery_time, etc.)
    // is preserved on the marker and comes back as `m.meta` on click.
    const markers = restaurants.map(r => ({
      id: r.id,
      lng: r.longitude,
      lat: r.latitude,
      label: r.name,
      category: r.cuisine || 'Restaurant',   // drives pin colour + glyph
      rating: r.rating,
      delivery_time_min: r.delivery_time_min,
    }));

    const selected = restaurants.find(r => r.id === selectedId);

    return (
      <div style={{ position: 'relative', width: '100%', height: 'calc(100vh - 64px)' }}>
        <MapCanvas
          center={CENTER}
          zoom={[ZOOM]}
          basemap="[BASEMAP_URL]"
          markers={markers}
          activeMarkerId={selectedId}
          onMarkerClick={m => setSelectedId(m.id)}
          onReady={e => { engineRef.current = e; }}
          style={{ position: 'absolute', inset: 0 }}
        />
        {selected && (
          <RestaurantCard
            restaurant={selected}
            userLocation={userLocation}
            onClose={() => setSelectedId(null)}
          />
        )}
      </div>
    );
  }

  function RestaurantCard({ restaurant, userLocation, onClose }) {
    // Straight-line estimate — zero setup, works even if roads aren't loaded.
    // Feature 2 shows how to upgrade this to actual road-network routing.
    const dist = userLocation
      ? estimateTravel(userLocation, [restaurant.longitude, restaurant.latitude], { mode: 'driving' })
      : null;

    return (
      <div style={{
        position: 'absolute', bottom: 16, left: 16, right: 16,
        maxWidth: 380, padding: 16, borderRadius: 12,
        background: 'white', boxShadow: '0 8px 24px rgba(0,0,0,0.15)',
      }}>
        <button onClick={onClose} style={{ float: 'right' }}>×</button>
        <h3>{restaurant.name}</h3>
        <div>{restaurant.cuisine} · ★ {restaurant.rating}</div>
        {dist && (
          <div>{formatDistance(dist.distanceMeters)} away · ~{formatDuration(dist.durationSeconds)}</div>
        )}
        <a href={`/restaurants/${restaurant.id}`}>View menu →</a>
      </div>
    );
  }

CRITICAL: the parent element must have a real height. MapLibre renders into an
absolutely-positioned canvas and collapses to 0px inside an auto-height parent.
The `calc(100vh - 64px)` above assumes a 64px header; adjust accordingly. This
is the single most common way this integration silently fails.

────────────────────────────────────────────────────────────────────────────
FEATURE 2 — ACCURATE DELIVERY DISTANCE AND TIME

Straight-line estimates (Feature 1) are fine for a "how far is this?" glance but
undercount real delivery distance/time because they ignore that roads aren't
straight lines. tec-mapkit ships real road-network routing built on the same
GeoJSON — Dijkstra weighted by estimated travel time per road class.

Upgrade RestaurantMap to fetch the road data once, then compute proper routes:

  import { useState, useEffect, useRef } from 'react';
  import { MapCanvas } from 'tec-mapkit/react';
  import { formatDistance, formatDuration } from 'tec-mapkit';

  export default function RestaurantMap({ restaurants, userLocation }) {
    const [roads, setRoads] = useState(null);
    const [selectedId, setSelectedId] = useState(null);
    const [routeInfo, setRouteInfo] = useState(null);
    const engineRef = useRef(null);

    // Fetch the roads GeoJSON once when the component mounts.
    // The graph is built lazily on the first .route() call and cached.
    useEffect(() => {
      let alive = true;
      fetch('[ROADS_URL]').then(r => r.json()).then(d => { if (alive) setRoads(d); });
      return () => { alive = false; };
    }, []);

    // Compute a real road-network route when a restaurant is selected.
    useEffect(() => {
      if (!engineRef.current || !userLocation || !selectedId || !roads) {
        setRouteInfo(null);
        return;
      }
      const r = restaurants.find(x => x.id === selectedId);
      try {
        const result = engineRef.current.route(
          userLocation,
          [r.longitude, r.latitude],
          { weight: 'time' },
        );
        setRouteInfo(result);
      } catch (e) {
        // route() throws only if roadNetwork isn't set yet; a null return
        // means the two points aren't reachable on the network.
        setRouteInfo(null);
      }
    }, [selectedId, userLocation, roads, restaurants]);

    return (
      <div style={{ position: 'relative', width: '100%', height: 'calc(100vh - 64px)' }}>
        <MapCanvas
          center={[CENTER_LNG_LAT]}
          zoom={[ZOOM]}
          basemap="[BASEMAP_URL]"
          roadNetwork={roads}
          markers={/* same as before */}
          activeMarkerId={selectedId}
          onMarkerClick={m => setSelectedId(m.id)}
          onReady={e => { engineRef.current = e; }}
        />
        {routeInfo && (
          <div style={{
            position: 'absolute', top: 16, left: 16, padding: '8px 14px',
            background: 'white', borderRadius: 8, fontSize: 14,
          }}>
            {formatDistance(routeInfo.distanceMeters)} by road ·
            ~{formatDuration(routeInfo.durationSeconds)} delivery
          </div>
        )}
      </div>
    );
  }

Notes on routing:
- The graph builds once (roughly half a second on a 20k-feature extract),
  then each .route() query is a few milliseconds. Don't rebuild per query.
- weight: 'time' picks the fastest route (motorway > residential > footway,
  even if geometrically longer). weight: 'distance' picks the shortest by
  metres. For food delivery, 'time' is what you want.
- .route() returns null if the two points are more than 500m from any road,
  or if they're on disconnected road components — treat that as "we can't
  compute this route" and fall back to estimateTravel() for a rough figure.
- .route() throws if roadNetwork isn't set. Don't catch and ignore — that
  means the roads haven't loaded yet.

────────────────────────────────────────────────────────────────────────────
FEATURE 3 (OPTIONAL) — DELIVERY ADDRESS PICKER

Add a checkout step where the user drops a pin on their delivery address.
Cheapest implementation: track map centre + a fixed crosshair overlay, so
the user pans the map to align their location under the crosshair.

  import { useState, useRef } from 'react';
  import { MapCanvas } from 'tec-mapkit/react';

  export default function AddressPicker({ onConfirm }) {
    const [view, setView] = useState({ lng: [CENTER_LNG_LAT][0], lat: [CENTER_LNG_LAT][1] });

    return (
      <div style={{ position: 'relative', height: 400 }}>
        <MapCanvas
          center={[CENTER_LNG_LAT]}
          zoom={17}
          basemap="[BASEMAP_URL]"
          onMove={setView}
        />
        {/* Fixed crosshair — visually indicates the pin position */}
        <div style={{
          position: 'absolute', top: '50%', left: '50%',
          transform: 'translate(-50%, -100%)', pointerEvents: 'none',
          fontSize: 32,
        }}>📍</div>
        <button
          onClick={() => onConfirm({ lng: view.lng, lat: view.lat })}
          style={{ position: 'absolute', bottom: 16, left: '50%', transform: 'translateX(-50%)' }}
        >
          Confirm this location
        </button>
      </div>
    );
  }

Persist { lng, lat } on the order so drivers get real coordinates, not just
a text address.

────────────────────────────────────────────────────────────────────────────
RULES
- Never modify anything inside node_modules/tec-mapkit — report gaps upstream
  rather than patching around them.
- The wrapper's CSS is `style`. The MapLibre style is `mapStyle`. Do NOT pass
  a CSS object to `mapStyle` — the map will silently never finish loading.
- markers defaults to [] — pins render only when you pass an array.
- The default attribution "© OpenStreetMap contributors" appears on the map;
  leave it. It's required by OSM's ODbL license and this app inherits that
  obligation as soon as it serves OSM-derived data.

VERIFY BEFORE FINISHING
1. Restaurant map view renders tiles (not blank/black), pans and zooms smoothly.
2. Restaurant pins appear at correct locations. Clicking a pin opens the card.
3. Distance figures on cards look plausible (5km, not 5000km or 0m).
4. Browser console has no errors. In particular:
     "missing required property version"  -> CSS passed to mapStyle
     map is 0px tall                      -> parent container has no height
     403                                  -> you're using a hosted server URL
                                             and this origin isn't allowed on
                                             the key (talk to whoever issued it)
5. If Feature 2 shipped: route info updates when you click different pins,
   distances by road are LARGER than straight-line distances (they should be).
6. TypeScript compiles with no errors and no @types/tec-mapkit installed —
   the package ships its own types.
```

---

## How to fill in the values before sending

- **`BASEMAP_URL`** / **`ROADS_URL`** — the path to your GeoJSON. If you're
  self-hosting it (recommended for a food-delivery app so the map keeps working
  even if TEC is down), use `/map.geojson` and drop the file in Owlit's `public/`.
- **`CENTER_LNG_LAT`** — the coordinate the map opens on. For TEC's area that's
  `[77.962, 30.402]`. Owlit will want its own — pick a point roughly central to
  the delivery zone.
- **`ZOOM`** — 12 = neighborhood view, 14 = few blocks, 16 = street level. `14`
  is a good default for a restaurant browse view.

## What this deliberately leaves out

- **Delivery driver tracking** (live moving marker). Real-time backend
  (Supabase Realtime channels or WebSockets) is a bigger design decision than
  should land in a first integration prompt. Once orders and drivers exist, it's
  a small feature on top: subscribe to driver location updates, call
  `engine.setMarkers([...restaurantPins, driverMarker])` on every update.
- **Address search / geocoding** (typing "MG Road" and getting a pin). tec-mapkit
  doesn't ship a geocoder — that's a separate service (Nominatim is free, has
  usage limits). Point Owlit at that separately when needed.
- **Coverage-area polygons**. If each vendor has a delivery radius, you can pass
  those to the map as `zones={geojson}`. Skipped here to keep the first prompt
  focused.
