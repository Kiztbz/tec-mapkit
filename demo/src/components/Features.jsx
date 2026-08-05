const FEATURES = [
  {
    title: 'Works on install',
    body: <>Ships with a real campus basemap and its zones. <code>{'<MapCanvas />'}</code> with zero props renders an actual map, not an empty rectangle.</>,
  },
  {
    title: 'Clustered markers',
    body: <>Auto-clustering below zoom 14, canvas-generated icons per category, weighted symbol sorting. No sprite sheets to ship.</>,
  },
  {
    title: 'Road-network routing',
    body: <><code>engine.route(a, b)</code> — Dijkstra weighted by estimated travel time per road class, returns distance, duration, and the path.</>,
  },
  {
    title: 'Own your data',
    body: <>Bring your own OpenStreetMap extract when you outgrow the bundled one. No hosted tiles, no per-request billing, no vendor lock-in.</>,
  },
  {
    title: 'React or vanilla',
    body: <>Framework-agnostic <code>MapEngine</code> core, with an optional React binding at <code>tec-mapkit/react</code>. Zero React overhead if you don't need it.</>,
  },
  {
    title: 'Themed by default',
    body: <>Three palettes ship: <code>midnight</code>, <code>slate</code>, <code>daylight</code>. Or pass your own token bag. Zone colours come from the data.</>,
  },
];

export default function Features() {
  return (
    <section className="features">
      {FEATURES.map((f) => (
        <div className="feature" key={f.title}>
          <h3>{f.title}</h3>
          <p>{f.body}</p>
        </div>
      ))}
    </section>
  );
}
