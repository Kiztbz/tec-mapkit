import { useEffect, useMemo, useState } from 'react';
// tec-mapkit/authoring, not tec-mapkit/react: this tool renders districts and
// businesses that don't exist in the shipped bundle yet — the draft being
// edited — which the public component deliberately refuses to accept. See
// packages/mapkit/src/restrict.js.
import { MapCanvas } from 'tec-mapkit/authoring';
import { campusBasemap, CAMPUS_VIEW } from 'tec-mapkit/campus';
import { loadDistricts, saveDistricts, loadBusinesses, saveBusinesses } from './api.js';

const REGEN_CMD = 'node scripts/gen-overlays.mjs';

const slug = (s) => s.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'item';
const uniqueId = (base, taken) => {
  let id = slug(base), n = 2;
  while (taken.has(id)) id = `${slug(base)}-${n++}`;
  return id;
};

const EMPTY_DISTRICTS = { type: 'FeatureCollection', features: [] };

export default function App() {
  const [engine, setEngine] = useState(null);
  const [tab, setTab] = useState('districts');

  const [districts, setDistricts] = useState(EMPTY_DISTRICTS);
  const [businesses, setBusinesses] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [saveState, setSaveState] = useState({ status: 'idle', message: '' });

  // 'view' | 'draw-district' | 'place-business'
  const [mode, setMode] = useState('view');
  const [drawPoints, setDrawPoints] = useState([]);

  const [districtDraft, setDistrictDraft] = useState(null); // form state, or null when closed
  const [businessDraft, setBusinessDraft] = useState(null);

  useEffect(() => {
    Promise.all([loadDistricts(), loadBusinesses()])
      .then(([d, b]) => { setDistricts(d); setBusinesses(b); setLoaded(true); })
      .catch((err) => setSaveState({ status: 'error', message: `Couldn't load data: ${err.message}` }));
  }, []);

  /* Map click handling for the two interactive modes. Registered directly on
   * the underlying MapLibre instance — MapCanvas has no "draw a shape for me"
   * API of its own, nor should it; that's this tool's job, not the library's. */
  useEffect(() => {
    if (!engine?.map) return undefined;
    const map = engine.map;
    const picking = mode === 'draw-district' || mode === 'place-business';

    /*
     * MapLibre only fires 'click' when the pointer barely moves between
     * mousedown and mouseup (clickTolerance, 3px by default) — anything past
     * that and it's classified as a drag-pan instead, and 'click' never
     * fires at all. A real mouse or trackpad drifts past 3px far more often
     * than a scripted test click does, so this is exactly the kind of thing
     * that looks broken in actual use while appearing to work in code
     * review. Disabling drag-pan while picking a point removes the ambiguity
     * entirely — every mousedown+mouseup in these modes becomes a click,
     * full stop — and it's the right call anyway: panning mid-placement
     * only works against trying to click a precise spot.
     */
    if (picking) map.dragPan.disable();

    const onClick = (e) => {
      const lng = Math.round(e.lngLat.lng * 1e6) / 1e6;
      const lat = Math.round(e.lngLat.lat * 1e6) / 1e6;
      if (mode === 'draw-district') {
        setDrawPoints((pts) => [...pts, [lng, lat]]);
      } else if (mode === 'place-business') {
        setMode('view');
        setBusinessDraft({ id: null, name: '', category: '', lng, lat, address: '', phone: '', website: '', rating: '' });
      }
    };
    map.on('click', onClick);

    return () => {
      // Not `engine.map` here — MapCanvas's own cleanup can null that out
      // (engine.destroy() → this.map = null) before this effect's cleanup
      // runs, e.g. during React StrictMode's mount→unmount→remount churn.
      // Closing over the local `map` reference keeps these calls targeting
      // the instance they actually subscribed to, which is always safe.
      map.off('click', onClick);
      if (picking) map.dragPan.enable();
    };
  }, [engine, mode]);

  // Escape backs out of whatever's in progress — drawing, placing, or an
  // open form — without hunting for the right Cancel button.
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key !== 'Escape') return;
      if (mode === 'draw-district') { setMode('view'); setDrawPoints([]); }
      else if (mode === 'place-business') setMode('view');
      setDistrictDraft(null);
      setBusinessDraft(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mode]);

  /* Live preview while drawing: the in-progress ring rendered as one more
   * zone feature, styled distinctly, removed the moment drawing ends. */
  const districtsForMap = useMemo(() => {
    if (mode !== 'draw-district' || drawPoints.length < 3) return districts;
    const ring = [...drawPoints, drawPoints[0]];
    return {
      ...districts,
      features: [
        ...districts.features,
        {
          type: 'Feature',
          properties: { id: '__draft__', name: 'New district (drawing…)', color: '#2DE2E6', accent: '#2DE2E6' },
          geometry: { type: 'Polygon', coordinates: [ring] },
        },
      ],
    };
  }, [districts, mode, drawPoints]);

  const persistDistricts = async (next) => {
    setDistricts(next);
    setSaveState({ status: 'saving', message: '' });
    try {
      await saveDistricts(next);
      setSaveState({ status: 'saved', message: 'districts.json' });
    } catch (err) {
      setSaveState({ status: 'error', message: err.message });
    }
  };

  const persistBusinesses = async (next) => {
    setBusinesses(next);
    setSaveState({ status: 'saving', message: '' });
    try {
      await saveBusinesses(next);
      setSaveState({ status: 'saved', message: 'businesses.json' });
    } catch (err) {
      setSaveState({ status: 'error', message: err.message });
    }
  };

  // True while any interactive flow — drawing, placing, or an open form —
  // has claimed the map/panel. Previously the "+ New…" buttons only checked
  // `mode`, which stays 'view' while an Edit drawer is open (editing doesn't
  // change mode), so clicking "+ New business" while already editing one
  // silently discarded the in-progress edit and started placing a second pin
  // on top of it. Gating every entry point on this instead closes that hole.
  const busy = mode !== 'view' || districtDraft !== null || businessDraft !== null;

  const startDrawDistrict = () => { setMode('draw-district'); setDrawPoints([]); };
  const cancelDraw = () => { setMode('view'); setDrawPoints([]); };
  const finishDraw = () => {
    if (drawPoints.length < 3) return;
    setDistrictDraft({
      id: null, name: '', color: '#1e4a28', accent: '#4ade80', description: '',
      geometry: { type: 'Polygon', coordinates: [[...drawPoints, drawPoints[0]]] },
    });
    setMode('view');
    setDrawPoints([]);
  };

  const editDistrict = (feature) => {
    const p = feature.properties;
    setDistrictDraft({
      id: feature._id, name: p.name, color: p.color, accent: p.accent,
      description: p.description ?? '', geometry: feature._rawGeometry,
    });
  };

  const saveDistrictDraft = (form) => {
    const existingIds = new Set(districts.features.map((f) => f.properties.id).filter((id) => id !== form.id));
    const id = form.id ?? uniqueId(form.name, existingIds);
    const feature = {
      type: 'Feature',
      properties: { id, name: form.name, color: form.color, accent: form.accent, description: form.description },
      geometry: form.geometry,
    };
    const next = {
      ...districts,
      features: form.id
        ? districts.features.map((f) => (f.properties.id === form.id ? feature : f))
        : [...districts.features, feature],
    };
    persistDistricts(next);
    setDistrictDraft(null);
  };

  const deleteDistrict = (id) => {
    if (!confirm(`Delete district "${id}"? This can't be undone here — it's still in git history.`)) return;
    persistDistricts({ ...districts, features: districts.features.filter((f) => f.properties.id !== id) });
  };

  const startPlaceBusiness = () => setMode('place-business');
  const editBusiness = (b) => setBusinessDraft({ ...b, rating: b.rating ?? '' });

  const saveBusinessDraft = (form) => {
    const existingIds = new Set(businesses.map((b) => b.id).filter((id) => id !== form.id));
    const id = form.id ?? uniqueId(form.name, existingIds);
    const { id: _drop, ...rest } = form;
    const cleaned = Object.fromEntries(
      Object.entries({
        ...rest,
        id,
        // <input type="number"> hands back strings, always — gen-overlays.mjs
        // validates lng/lat with Number.isFinite(), which rejects a numeric
        // string outright rather than coercing it, so this has to happen here.
        lng: Number(form.lng),
        lat: Number(form.lat),
        rating: form.rating === '' ? undefined : Number(form.rating),
      })
        .filter(([, v]) => v !== undefined && v !== ''),
    );
    const next = form.id
      ? businesses.map((b) => (b.id === form.id ? cleaned : b))
      : [...businesses, cleaned];
    persistBusinesses(next);
    setBusinessDraft(null);
  };

  const deleteBusiness = (id) => {
    if (!confirm(`Delete business "${id}"? This can't be undone here — it's still in git history.`)) return;
    persistBusinesses(businesses.filter((b) => b.id !== id));
  };

  return (
    <div className="admin-shell">
      <div className={`admin-map${mode !== 'view' ? ' is-picking' : ''}`}>
        <MapCanvas
          /* Minted by the dev server from the local signing key — see
             devLicensePlugin() in vite.config.js. There is no internal
             bypass; this tool is licensed like any other consumer. */
          apiKey={__MAPKIT_DEV_KEY__}
          basemap={campusBasemap}
          center={CAMPUS_VIEW.center}
          zoom={CAMPUS_VIEW.zoom}
          minZoom={CAMPUS_VIEW.minZoom}
          maxZoom={CAMPUS_VIEW.maxZoom}
          maxBounds={CAMPUS_VIEW.maxBounds}
          zones={districtsForMap}
          markers={businesses.map((b) => ({ ...b, label: b.name }))}
          /*
           * The single most important line in this file. Clustering defaults
           * to true, and the pin layers it drives have minzoom: 14 — below
           * that, individual markers don't render *at all*, clustered or not.
           * The admin's default view sits at zoom 11.5 (CAMPUS_VIEW). With
           * clustering left on, every business — newly placed or already
           * saved — is completely invisible until you manually zoom in past
           * 14: you place a pin, save it, and nothing visibly happens. That's
           * "adding businesses doesn't work," even though the save to disk
           * is fine. It also means clicking a cluster circle simultaneously
           * fires the engine's own zoom-to-expand *and* this tool's
           * place/edit handlers — two conflicting reactions to one click.
           * A handful of pins on an editing map should just always be
           * visible and individually clickable; clustering is a rendering
           * optimisation for hundreds of them, not something this tool needs.
           */
          clustering={false}
          onReady={setEngine}
          onMarkerClick={(m) => {
            // MapLibre fires this layer-specific handler *and* the map-wide
            // click listener above for the same click — without this guard,
            // clicking an existing pin while placing a new business would
            // both drop the new pin and pop open the old one's edit form.
            // `busy`, not just `mode`, so it's also blocked while a draft
            // form is already open (editing doesn't change `mode`).
            if (busy) return;
            const b = businesses.find((x) => x.id === m.id);
            if (b) editBusiness(b);
          }}
          onZoneClick={(props) => {
            if (busy || props.id === '__draft__') return;
            const feature = districts.features.find((f) => f.properties.id === props.id);
            if (feature) editDistrict({ ...feature, _id: props.id, _rawGeometry: feature.geometry });
          }}
        />
        {mode === 'draw-district' && (
          <div className="mode-banner">
            Drawing district — click to add points ({drawPoints.length} so far, need 3+).
            <button onClick={finishDraw} disabled={drawPoints.length < 3}>Finish</button>
            <button onClick={cancelDraw} className="secondary">Cancel</button>
          </div>
        )}
        {mode === 'place-business' && (
          <div className="mode-banner">
            Click the map to place the new business.
            <button onClick={() => setMode('view')} className="secondary">Cancel</button>
          </div>
        )}
      </div>

      <aside className="admin-panel">
        <header>
          <h1>tec-mapkit admin</h1>
          <p className="dim">Local-only. Edits write straight to <code>data/*.json</code> in packages/mapkit.</p>
        </header>

        <SaveStatus state={saveState} />

        <nav className="tabs">
          <button className={tab === 'districts' ? 'active' : ''} onClick={() => setTab('districts')}>
            Districts ({districts.features.length})
          </button>
          <button className={tab === 'businesses' ? 'active' : ''} onClick={() => setTab('businesses')}>
            Businesses ({businesses.length})
          </button>
        </nav>

        {!loaded ? (
          <p className="dim">Loading…</p>
        ) : tab === 'districts' ? (
          <>
            <button className="primary" onClick={startDrawDistrict} disabled={busy}>+ New district</button>
            <ul className="entity-list">
              {districts.features.map((f) => (
                <li key={f.properties.id}>
                  <span className="swatch" style={{ background: f.properties.color }} />
                  <span className="entity-name">{f.properties.name}</span>
                  <button disabled={busy} onClick={() => editDistrict({ ...f, _id: f.properties.id, _rawGeometry: f.geometry })}>Edit</button>
                  <button className="danger" disabled={busy} onClick={() => deleteDistrict(f.properties.id)}>Delete</button>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <>
            <button className="primary" onClick={startPlaceBusiness} disabled={busy}>+ New business</button>
            <ul className="entity-list">
              {businesses.map((b) => (
                <li key={b.id}>
                  <span className="entity-name">{b.name}</span>
                  <span className="entity-sub dim">{b.category}</span>
                  <button disabled={busy} onClick={() => editBusiness(b)}>Edit</button>
                  <button className="danger" disabled={busy} onClick={() => deleteBusiness(b.id)}>Delete</button>
                </li>
              ))}
            </ul>
          </>
        )}

        <footer>
          <p className="dim">After editing, rebuild the shipped bundle:</p>
          <pre onClick={() => navigator.clipboard?.writeText(REGEN_CMD)} title="Click to copy">{REGEN_CMD}</pre>
        </footer>
      </aside>

      {districtDraft && (
        <DistrictForm
          draft={districtDraft}
          onCancel={() => setDistrictDraft(null)}
          onSave={saveDistrictDraft}
        />
      )}
      {businessDraft && (
        <BusinessForm
          draft={businessDraft}
          onCancel={() => setBusinessDraft(null)}
          onSave={saveBusinessDraft}
        />
      )}
    </div>
  );
}

function SaveStatus({ state }) {
  if (state.status === 'idle') return null;
  const label = { saving: 'Saving…', saved: `Saved ${state.message}`, error: `Error: ${state.message}` }[state.status];
  return <div className={`save-status ${state.status}`}>{label}</div>;
}

function DistrictForm({ draft, onCancel, onSave }) {
  const [form, setForm] = useState(draft);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  return (
    <div className="drawer">
      <h2>{draft.id ? 'Edit district' : 'New district'}</h2>
      <label>Name <input value={form.name} onChange={set('name')} autoFocus /></label>
      <label>Color <input type="color" value={form.color} onChange={set('color')} /></label>
      <label>Accent <input type="color" value={form.accent} onChange={set('accent')} /></label>
      <label>Description <textarea value={form.description} onChange={set('description')} rows={2} /></label>
      <div className="drawer-actions">
        <button className="primary" disabled={!form.name} onClick={() => onSave(form)}>Save</button>
        <button className="secondary" onClick={onCancel}>Cancel</button>
      </div>
    </div>
  );
}

function BusinessForm({ draft, onCancel, onSave }) {
  const [form, setForm] = useState(draft);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  return (
    <div className="drawer">
      <h2>{draft.id ? 'Edit business' : 'New business'}</h2>
      <label>Name <input value={form.name} onChange={set('name')} autoFocus /></label>
      <label>Category <input value={form.category} onChange={set('category')} placeholder="Restaurant, Cafe, Shop…" /></label>
      <div className="coord-row">
        <label>Lng <input type="number" step="any" value={form.lng} onChange={set('lng')} /></label>
        <label>Lat <input type="number" step="any" value={form.lat} onChange={set('lat')} /></label>
      </div>
      <label>Address <input value={form.address ?? ''} onChange={set('address')} /></label>
      <label>Phone <input value={form.phone ?? ''} onChange={set('phone')} /></label>
      <label>Website <input value={form.website ?? ''} onChange={set('website')} /></label>
      <label>Rating <input type="number" min="0" max="5" step="0.1" value={form.rating ?? ''} onChange={set('rating')} /></label>
      <div className="drawer-actions">
        <button className="primary" disabled={!form.name || !form.category} onClick={() => onSave(form)}>Save</button>
        <button className="secondary" onClick={onCancel}>Cancel</button>
      </div>
    </div>
  );
}
