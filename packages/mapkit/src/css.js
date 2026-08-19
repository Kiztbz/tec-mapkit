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

/**
 * The directions panel. Unlike the rules above this is not a fallback for a
 * missing MapLibre stylesheet — it styles a control this package renders
 * itself, so it is always injected. Everything is namespaced under `mk-` and
 * kept to plain properties so a host app can override any of it without
 * fighting specificity.
 */
const DIRECTIONS_CSS = `
.mk-directions{position:absolute;left:12px;right:12px;bottom:12px;z-index:4;display:flex;flex-direction:column;gap:10px;padding:12px 14px;border-radius:12px;background:rgba(10,21,24,0.95);border:1px solid rgba(255,255,255,0.14);box-shadow:0 16px 40px -16px rgba(0,0,0,0.85);color:#EDE6D6;font:13px/1.45 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;-webkit-backdrop-filter:blur(12px);backdrop-filter:blur(12px)}
.mk-directions button{padding:6px 11px;border-radius:6px;background:#152524;color:inherit;border:1px solid rgba(255,255,255,0.16);font:inherit;cursor:pointer}
.mk-directions button:hover:not(:disabled){border-color:#E8C979}
.mk-directions button:disabled{opacity:0.45;cursor:default}

.mk-dir-head{display:flex;align-items:center;gap:8px}
.mk-dir-modes{display:flex;gap:4px;padding:3px;border-radius:8px;background:rgba(255,255,255,0.05)}
.mk-dir-modes button{padding:4px 12px;border:none;background:transparent;border-radius:6px;font-size:12px;color:#9DA898}
.mk-dir-modes button.is-active{background:#E8C979;color:#1A1206;font-weight:600}
.mk-dir-modes button:hover:not(.is-active){color:#EDE6D6}
.mk-dir-collapse{margin-left:auto;width:26px;height:26px;padding:0!important;line-height:1;font-size:16px;color:#9DA898}

.mk-dir-fields{display:flex;align-items:flex-end;gap:8px;min-width:0}
.mk-dir-field{display:flex;flex-direction:column;gap:4px;flex:1 1 0;min-width:0}
.mk-dir-label{font-size:10px;letter-spacing:0.1em;text-transform:uppercase;color:#9DA898}
.mk-dir-row{display:flex;gap:6px;min-width:0}
.mk-dir-select{flex:1;min-width:0;padding:7px 8px;border-radius:6px;background:#0A1518;color:inherit;border:1px solid rgba(255,255,255,0.16);font:inherit}
.mk-dir-pick{white-space:nowrap}
.mk-dir-pick.is-active{background:#E8C979;color:#1A1206;border-color:#E8C979;font-weight:600}
.mk-dir-swap{margin-bottom:1px;padding:7px 9px!important;line-height:1}

.mk-dir-foot{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
.mk-dir-readout{display:inline-flex;align-items:baseline;gap:7px;padding:5px 11px;border-radius:6px;background:rgba(232,201,121,0.15);color:#E8C979;white-space:nowrap}
.mk-dir-readout b{font-size:15px}
.mk-dir-mode-name{opacity:0.75}
.mk-dir-sep{opacity:0.45}
.mk-dir-hint{color:#79857A}
.mk-dir-error{color:#E08898}
.mk-dir-clear{margin-left:auto}
.mk-dir-reopen{position:absolute;left:12px;bottom:12px;z-index:4;padding:9px 16px;border-radius:999px;background:rgba(10,21,24,0.95);color:#EDE6D6;border:1px solid rgba(255,255,255,0.16);font:600 13px system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;cursor:pointer;box-shadow:0 10px 26px -12px rgba(0,0,0,0.85)}
.mk-dir-reopen:hover{border-color:#E8C979}

@media (max-width:560px){.mk-dir-fields{flex-wrap:wrap}.mk-dir-field{flex:1 1 100%}.mk-dir-swap{display:none}}

/* Info card — listings, trails and quests. */
.mk-card{position:absolute;top:12px;right:12px;z-index:5;width:min(300px,calc(100% - 24px));padding:16px 18px;border-radius:12px;background:rgba(10,21,24,0.96);border:1px solid rgba(255,255,255,0.14);box-shadow:0 16px 40px -16px rgba(0,0,0,0.85);color:#EDE6D6;font:13px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;-webkit-backdrop-filter:blur(12px);backdrop-filter:blur(12px)}
.mk-card.is-quest{border-color:rgba(199,125,196,0.55);box-shadow:0 16px 40px -16px rgba(0,0,0,0.85),0 0 40px -14px rgba(199,125,196,0.6)}
.mk-card-close{position:absolute;top:8px;right:8px;width:26px;height:26px;padding:0;border:none;background:transparent;color:#79857A;font-size:19px;line-height:1;cursor:pointer;border-radius:6px}
.mk-card-close:hover{color:#EDE6D6;background:rgba(255,255,255,0.07)}
.mk-card-eyebrow{font-size:10px;letter-spacing:0.16em;text-transform:uppercase;color:#9DA898;margin-bottom:5px;padding-right:24px}
.mk-card-quest-flag{color:#C77DC4}
.mk-card-title{margin:0 0 8px;font-family:Cinzel,"Trajan Pro",Georgia,"Times New Roman",serif;font-size:17px;font-weight:700;letter-spacing:0.02em;padding-right:24px}
.mk-card-desc{margin:0 0 12px;color:#9DA898}
.mk-card-rows{display:flex;flex-direction:column;gap:5px;margin-bottom:12px}
.mk-card-row{display:flex;gap:10px;font-size:12.5px}
.mk-card-key{flex:0 0 62px;color:#79857A}
.mk-card-val{flex:1;min-width:0;color:#D6D0C0;word-break:break-word}
.mk-card-val a{color:#E8C979;text-decoration:none}
.mk-card-rating{color:#E8C979;letter-spacing:1px}
.mk-card-rating-num{color:#9DA898;margin-left:6px;letter-spacing:0}
.mk-card-reward{margin-top:4px;padding:7px 11px;border-radius:6px;background:rgba(199,125,196,0.16);color:#C77DC4;font-size:12px;font-weight:600}
.mk-card-actions{display:flex;gap:8px;flex-wrap:wrap}
.mk-card-btn{flex:1 1 auto;padding:8px 12px;border-radius:7px;background:#152524;color:#EDE6D6;border:1px solid rgba(255,255,255,0.16);font:inherit;font-weight:600;font-size:12.5px;text-align:center;text-decoration:none;cursor:pointer;white-space:nowrap}
.mk-card-btn:hover{border-color:#E8C979}
.mk-card-btn.is-partner{background:#E8C979;color:#1A1206;border-color:#E8C979}
.mk-card-btn.is-partner:hover{filter:brightness(1.08)}
.mk-card-btn.is-rentie{background:#C77DC4;border-color:#C77DC4;color:#fff}
.mk-card-btn.is-owlit{background:#D89A5C;border-color:#D89A5C;color:#221004}

@media (max-width:560px){.mk-card{top:auto;bottom:auto;right:12px;left:12px;width:auto}}

.mk-locked{position:absolute;inset:0;z-index:5;display:flex;align-items:center;justify-content:center;padding:24px;background:#0A1518;color:#EDE6D6;font:14px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
.mk-locked-card{max-width:420px;padding:20px 22px;border-radius:10px;background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.14);text-align:center}
.mk-locked-title{font-weight:700;margin-bottom:8px}
.mk-locked-body{margin:0;color:#9DA898;font-size:13px}
.mk-locked.is-setup .mk-locked-card{border-color:rgba(232,201,121,0.45);text-align:left}
.mk-locked-hint{margin:12px 0 0;padding-top:10px;border-top:1px solid rgba(255,255,255,0.09);color:#79857A;font-size:12px}
.mk-locked-hint code{padding:2px 6px;border-radius:4px;background:rgba(232,201,121,0.12);color:#E8C979;font-family:ui-monospace,SFMono-Regular,Consolas,monospace}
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

  // The MapLibre fallback is conditional; the directions panel's own styles
  // are not — it is a control this package renders, so nothing else would
  // ever provide them.
  const el = doc.createElement('style');
  el.id = STYLE_ID;
  el.textContent = hasMapLibreCss ? DIRECTIONS_CSS : CSS + DIRECTIONS_CSS;
  // Prepended so an app's own overrides, wherever they sit, still win.
  doc.head.prepend(el);
}

/** Test seam — lets a suite re-run the probe against a fresh document. */
export function resetBaseStyles() {
  checked = false;
}
