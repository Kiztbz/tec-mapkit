import { useState } from 'react';
// The actual point of this component: these imports come from the real,
// installed npm package (declared in package.json and resolved through the
// workspace), not from packages/mapkit/src. Everything below renders exactly
// the way it would in any project that ran `npm install tec-mapkit`.
//
// Note what is *not* imported here: maplibre-gl, and any map data. The engine
// imports the peer dependency itself and ships its own basemap, districts and
// business listings, so this page exercises the same zero-setup path the
// install instructions promise.
import { MapCanvas, useMapEngine } from 'tec-mapkit/react';
import { formatDistance, formatDuration } from 'tec-mapkit';
// Read straight from the package's own data so the buttons exist before the
// map has finished mounting — engine.getQuests() only answers once it's ready.
import { campusQuests } from 'tec-mapkit/campus';
import { DEMO_KEY } from '../demoKey.js';

const SNIPPET = `import { MapCanvas } from 'tec-mapkit/react';

<MapCanvas
  apiKey={process.env.MAPKIT_KEY}
  directions
  onMarkerClick={(m) => setSelected(m)}
  onRouteChange={(r) => setEta(r)}
/>

// One key and the whole thing works. The campus map,
// its districts, its listings and the directions
// between them all ship inside the package — nothing
// to fetch, nothing to host, no tile bill.`;

export default function LiveDemo() {
  const { engine, onReady, region } = useMapEngine();
  const [clicked, setClicked] = useState(null);
  const [route, setRoute] = useState(null);
  const [quest, setQuest] = useState(null);
  const [error, setError] = useState(null);

  /*
   * Geofences are the one feature you can't demo on a laptop: they fire when
   * you physically stand somewhere. `updatePosition()` exists precisely so a
   * simulated fix can drive them, which is what these buttons do — the same
   * code path `startQuests()` feeds from a real GPS watch, just with the
   * position supplied rather than measured.
   */
  const walkTo = (q) => engine?.updatePosition([q.lng, q.lat]);
  const leaveAll = () => { engine?.resetQuests(); setQuest(null); };

  return (
    <section id="demo" className="demo-section">
      <div className="demo-heading">
        <div className="eyebrow">live demo</div>
        <h2>Walk it yourself</h2>
        <p>
          Everything below arrived with <code>npm install tec-mapkit</code> — the land, the
          trails, the listings and the quests bound to them. This page holds no map data of
          its own and fetches none. Click a lantern or a path; then stand somewhere.
        </p>
      </div>

      <div className="demo-layout">
        <div className="demo-wrap">
          {/* MapCanvas fills its parent (height:100%) rather than sizing
              itself — same reason the README calls out everywhere else:
              the parent needs the real, explicit height. */}
          <div className="demo-map">
            <MapCanvas
              style={{ position: 'absolute', inset: 0 }}
              apiKey={DEMO_KEY}
              directions
              activeMarkerId={clicked?.id ?? null}
              onMarkerClick={(m) => setClicked(m)}
              onRouteChange={setRoute}
              onQuestEnter={setQuest}
              onQuestLeave={() => setQuest(null)}
              onReady={onReady}
              onError={(e) => setError(String(e?.message ?? e))}
            />
          </div>
          <div className="region-readout">
            zone: <b>{region ?? 'none'}</b>
          </div>
          {error && <div className="demo-error-banner">{error}</div>}
        </div>

        <div className="demo-panel">
          <div className="live-badge">
            <span className="pulse" aria-hidden="true" />
            live — {engine ? 'mounted from tec-mapkit/react' : 'mounting…'}
          </div>
          <pre className="demo-code"><code>{SNIPPET}</code></pre>

          <div className="quest-sim">
            <div className="quest-sim-head">
              Stand somewhere
              <span className="dim"> — quests wake to where you truly are, so step there from here</span>
            </div>
            <div className="quest-sim-buttons">
              {campusQuests.map((q) => (
                <button
                  key={q.id}
                  className={quest?.id === q.id ? 'is-active' : ''}
                  onClick={() => walkTo(q)}
                  disabled={!engine}
                  title={`${q.radius}m radius`}
                >
                  {q.name}
                </button>
              ))}
              <button onClick={leaveAll} disabled={!quest}>Walk away</button>
            </div>
          </div>

          <div className="marker-click-log">
            {quest
              ? <>Something stirs — <b>{quest.name}</b>{quest.reward && <> · badge <b>{quest.reward}</b></>}</>
              : route
                ? <>A way — <b>{formatDistance(route.distanceMeters)}</b> in{' '}
                  <b>{formatDuration(route.durationSeconds)}</b> over the ground</>
                : clicked
                  ? <>Clicked <b>{clicked.label}</b> — category <b>{clicked.category}</b></>
                  : 'Follow a path, open a lantern, or ask the map for a way between two places.'}
          </div>
        </div>
      </div>
    </section>
  );
}
