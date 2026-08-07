/** React bindings for tec-mapkit. */
import React from 'react';
import MapCanvasBase from './MapCanvas.jsx';
import { publicProps } from '../restrict.js';

/**
 * The campus map as a React component.
 *
 * Renders the basemap, districts and business listings this package ships
 * with. Props control how that map looks and behaves — camera, palette,
 * clustering, directions, which bundled layers are shown — not what it draws;
 * see restrict.js for why.
 *
 * The container fills its parent, so **the parent needs a height** — the most
 * common cause of a blank map. `<div style={{ height: '100vh' }}>` is enough.
 *
 * @example
 * // The whole thing.
 * <div style={{ height: 480 }}><MapCanvas /></div>
 *
 * @example
 * // With directions between the map's own places.
 * <MapCanvas directions palette="daylight" onRouteChange={r => setEta(r?.durationSeconds)} />
 */
export function MapCanvas(props) {
  return <MapCanvasBase {...publicProps(props)} />;
}

export { default as useMapEngine } from './useMapEngine.js';
