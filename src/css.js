/**
 * Fallback stylesheet for installs that haven't imported MapLibre's own CSS.
 *
 * MapLibre ships `maplibre-gl/dist/maplibre-gl.css` and expects you to import
 * it. Forgetting to is the single most common way a working map still looks
 * broken: the canvas positions itself fine, but the control corners collapse
 * into normal flow, so the attribution and zoom buttons stack *below* the map
 * and push the page around.
 *
 * Rather than let that be a mystery, the engine injects the handful of rules
 * that make an uncSSed map render correctly — but only after probing for
 * MapLibre's stylesheet and finding it absent, so a correct install is never
 * given a second, competing set of rules. Importing the real stylesheet is
 * still the right thing to do; this is a floor, not a replacement.
 */

const STYLE_ID = 'tec-mapkit-base-styles';

const CSS = `
.maplibregl-map{position:relative;overflow:hidden;font:12px/20px system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;-webkit-tap-highlight-color:transparent}
.maplibregl-canvas-container,.maplibregl-canvas{position:absolute;top:0;left:0}
.maplibregl-canvas-container.maplibregl-interactive{cursor:grab}
.maplibregl-canvas-container.maplibregl-interactive:active{cursor:grabbing}
.maplibregl-ctrl-top-left,.maplibregl-ctrl-top-right,.maplibregl-ctrl-bottom-left,.maplibregl-ctrl-bottom-right{position:absolute;z-index:2;pointer-events:none}
.maplibregl-ctrl-top-left{top:0;left:0}
.maplibregl-ctrl-top-right{top:0;right:0}
.maplibregl-ctrl-bottom-left{bottom:0;left:0}
.maplibregl-ctrl-bottom-right{bottom:0;right:0}
.maplibregl-ctrl{clear:both;margin:8px;pointer-events:auto;transform:translate(0)}
.maplibregl-ctrl-top-right .maplibregl-ctrl,.maplibregl-ctrl-bottom-right .maplibregl-ctrl{float:right}
.maplibregl-ctrl-group{border-radius:4px;background:#fff;box-shadow:0 0 0 2px rgba(0,0,0,.1)}
.maplibregl-ctrl-group button{display:block;width:29px;height:29px;padding:0;border:0;outline:0;background:transparent;cursor:pointer}
.maplibregl-ctrl-group button+button{border-top:1px solid #ddd}
.maplibregl-ctrl-attrib{margin:0;padding:0 5px;background:rgba(255,255,255,.72);font-size:11px;line-height:18px}
.maplibregl-ctrl-attrib a{color:rgba(0,0,0,.78);text-decoration:none}
.maplibregl-ctrl-attrib a:hover{text-decoration:underline}
.maplibregl-ctrl-attrib.maplibregl-compact{min-height:20px;padding:2px 24px 2px 8px;border-radius:12px}
.maplibregl-ctrl-attrib.maplibregl-compact-show{visibility:visible}
.maplibregl-ctrl-attrib.maplibregl-compact:not(.maplibregl-compact-show) .maplibregl-ctrl-attrib-inner{display:none}
.maplibregl-ctrl-attrib-button{position:absolute;top:0;right:0;width:24px;height:24px;border:0;border-radius:12px;background:rgba(255,255,255,.72) url("data:image/svg+xml;charset=utf-8,%3Csvg viewBox='0 0 20 20' xmlns='http://www.w3.org/2000/svg'%3E%3Cpath d='M9 5h2v2H9zm0 4h2v6H9z' fill='%23333'/%3E%3Ccircle cx='10' cy='10' r='9' fill='none' stroke='%23333' stroke-width='1.5'/%3E%3C/svg%3E") no-repeat 50%/16px;cursor:pointer}
.maplibregl-ctrl-attrib.maplibregl-compact-show .maplibregl-ctrl-attrib-button{display:none}
.maplibregl-marker{position:absolute;top:0;left:0;will-change:transform}
`;

let checked = false;

/**
 * Inject the fallback rules once per document, if MapLibre's CSS is missing.
 *
 * The probe reads `overflow` off a throwaway `.maplibregl-map` element:
 * MapLibre's stylesheet sets it to `hidden`, and nothing else would, so a
 * computed `visible` means the stylesheet isn't loaded.
 */
export function ensureBaseStyles(doc = typeof document !== 'undefined' ? document : null) {
  if (checked || !doc?.body) return;
  checked = true;
  if (doc.getElementById(STYLE_ID)) return;

  const probe = doc.createElement('div');
  probe.className = 'maplibregl-map';
  probe.style.cssText = 'width:0;height:0;visibility:hidden';
  doc.body.appendChild(probe);
  const hasMapLibreCss = doc.defaultView?.getComputedStyle(probe).overflow === 'hidden';
  probe.remove();
  if (hasMapLibreCss) return;

  const el = doc.createElement('style');
  el.id = STYLE_ID;
  el.textContent = CSS;
  // Prepended so an app's own overrides, wherever they sit, still win.
  doc.head.prepend(el);
}

/** Test seam — lets a suite re-run the probe against a fresh document. */
export function resetBaseStyles() {
  checked = false;
}
