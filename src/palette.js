/**
 * Basemap palettes.
 *
 * A palette is a flat token bag consumed by `createMapStyle()`. Ship your own
 * object with the same keys to brand the map for a different product.
 */

/** Cinematic near-black with warm light-on-dark roadwork. */
export const midnight = {
  background: '#09090a',
  residential: '#0f100d',
  commercial: '#131410',
  industrial: '#111210',
  park: '#0c1509',
  water: '#070e1a',
  waterway: '#0a1828',
  roadCasing: '#050505',
  motorway: '#e2d8a8',
  primary: '#c0b888',
  tertiary: '#7e7860',
  service: '#403e30',
};

/** Cool slate variant — lower contrast, better under bright overlays. */
export const slate = {
  background: '#0d1117',
  residential: '#131a22',
  commercial: '#161d26',
  industrial: '#141b23',
  park: '#0f1d16',
  water: '#08121f',
  waterway: '#0d1c2e',
  roadCasing: '#070a0e',
  motorway: '#c8d3e0',
  primary: '#93a1b3',
  tertiary: '#5c6878',
  service: '#333c48',
};

/** Neutral light basemap for print/report contexts. */
export const daylight = {
  background: '#f2efe9',
  residential: '#e8e4dc',
  commercial: '#e4e0d6',
  industrial: '#e0dcd2',
  park: '#d8e6cc',
  water: '#bcd6ea',
  waterway: '#a8c6de',
  roadCasing: '#d0cabe',
  motorway: '#ffffff',
  primary: '#fdfdfb',
  tertiary: '#f0ede6',
  service: '#e2ded6',
};

export const PALETTES = { midnight, slate, daylight };

export const DEFAULT_PALETTE = 'midnight';
