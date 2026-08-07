const FEATURES = [
  {
    title: 'The map is the package',
    body: <>The campus basemap, its districts and its listings all ship inside. <code>{'<MapCanvas />'}</code> with zero props renders a real, populated map — no API key, no tile server, nothing to fetch.</>,
  },
  {
    title: 'Directions built in',
    body: <>Pick two places and <code>directions</code> draws the route — Dijkstra over the campus roads, weighted by travel time per road class, with distance and duration.</>,
  },
  {
    title: 'Loads instantly',
    body: <>~320 KB of geometry, clipped to campus and simplified from a 24 MB extract. First paint is immediate rather than a progress bar you didn't ask for.</>,
  },
  {
    title: 'Curated, not crowdsourced',
    body: <>Districts and listings are authored deliberately through an admin tool and baked into the bundle — so every install shows the same reviewed data.</>,
  },
  {
    title: 'React or vanilla',
    body: <>Framework-agnostic <code>MapEngine</code> core, with an optional React binding at <code>tec-mapkit/react</code>. Zero React overhead if you don't need it.</>,
  },
  {
    title: 'Themed by default',
    body: <>Three palettes ship: <code>midnight</code>, <code>slate</code>, <code>daylight</code>. Or pass your own token bag. District colours come from the data.</>,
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
