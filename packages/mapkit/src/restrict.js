/**
 * The line between the shipped map and a generic map toolkit.
 *
 * tec-mapkit ships one map: the campus basemap, the districts and business
 * listings curated through packages/admin, and directions over that road
 * network. It deliberately does not accept someone else's geometry — the
 * product is the data, and a map that renders arbitrary GeoJSON is a different
 * product with different support and licensing questions attached.
 *
 * So the public entry points route their options through `publicOptions()`,
 * which drops the data-bearing ones. What stays is everything about *how* the
 * shipped map looks and behaves: camera, palette, clustering, directions,
 * which of the bundled layers are visible.
 *
 * The authoring entry point (`tec-mapkit/authoring`) skips this — packages/admin
 * has to pass the districts and businesses it is in the middle of editing, and
 * it is what produces the shipped data in the first place. It is internal to
 * this repo, is never deployed, and carries no compatibility promise.
 */

/**
 * Data-bearing names, split by entry point — because `style` means two
 * different things depending on which one you are looking at.
 *
 * On `MapEngine` it is a full MapLibre style spec (data). On `<MapCanvas>` it
 * is the wrapper's CSS (`mapStyle` is the spec there) — so a shared list would
 * silently delete every consumer's positioning CSS and leave the map
 * unstyled. The React binding and the engine therefore strip different sets.
 */
const ENGINE_DATA_OPTIONS = ['basemap', 'style', 'zones', 'markers', 'roadNetwork'];
const PROP_DATA_OPTIONS = ['basemap', 'mapStyle', 'zones', 'markers', 'roadNetwork'];

const warned = new Set();

/**
 * Strip data options, warning once per option name.
 *
 * A silent drop would be worse than the restriction: passing `basemap` and
 * getting the campus map anyway looks like the prop is broken. One clear
 * message naming the option and the reason costs nothing and answers it.
 */
function strip(options, keys) {
  const clean = { ...options };

  for (const key of keys) {
    if (clean[key] === undefined) continue;
    delete clean[key];

    if (!warned.has(key) && typeof console !== 'undefined') {
      warned.add(key);
      console.warn(
        `[mapkit] \`${key}\` is not supported — tec-mapkit renders the campus map ` +
        'it ships with. Use the palette, camera and directions options to change how ' +
        'that map looks and behaves.',
      );
    }
  }

  return clean;
}

/** Strip data options from `MapEngine` options. `style` is the map spec here. */
export function publicOptions(options = {}) {
  return strip(options, ENGINE_DATA_OPTIONS);
}

/** Strip data props from `<MapCanvas>` props. `style` is CSS here and is kept;
 *  `mapStyle` is the map spec and is not. */
export function publicProps(props = {}) {
  return strip(props, PROP_DATA_OPTIONS);
}

/** Test seam — lets a suite assert the warning fires more than once. */
export function resetRestrictionWarnings() {
  warned.clear();
}
