/**
 * Turning failures into something a person can act on.
 *
 * Every way this package can fail to mount produces the same symptom in a
 * browser: a rectangle that stays empty. A missing peer dependency, a key that
 * expired last week, a container with no height and a typo in the key are
 * indistinguishable from each other and from "the map is still loading".
 *
 * So each one gets a title, a sentence saying what to do, and a `setup` flag.
 * `setup` marks problems only the developer can fix — those get a nudge toward
 * `npx tec-mapkit doctor`. A lapsed or off-domain licence is not a setup
 * problem: an end user can legitimately hit it, and it should read as a plain
 * statement of fact rather than as a bug report.
 */

/**
 * @param {unknown} err
 * @returns {{code: string, title: string, detail: string, setup: boolean}}
 */
export function describeMountError(err) {
  if (err?.name === 'LicenseError') {
    const detail = String(err.message).replace(/^\[mapkit\]\s*/, '');
    const setup = err.code === 'missing' || err.code === 'malformed' || err.code === 'no-crypto';
    return {
      code: err.code ?? 'invalid',
      title: setup ? 'Map not configured' : 'Map unavailable',
      detail,
      setup,
    };
  }

  const message = String(err?.message ?? err);

  if (message.includes('maplibre-gl')) {
    return {
      code: 'no-maplibre',
      title: 'MapLibre is missing',
      detail: 'tec-mapkit needs its peer dependency. Run `npm install maplibre-gl`, '
        + 'or pass the module as the `maplibregl` prop if you load it another way.',
      setup: true,
    };
  }

  if (message.includes('`container` is required')) {
    return {
      code: 'no-container',
      title: 'No container to mount into',
      detail: 'The map had nowhere to render. This usually means the element was '
        + 'removed before mounting finished.',
      setup: true,
    };
  }

  return {
    code: 'unknown',
    title: 'The map failed to load',
    detail: message.replace(/^\[mapkit\]\s*/, ''),
    setup: true,
  };
}
