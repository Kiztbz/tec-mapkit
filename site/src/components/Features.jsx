const FEATURES = [
  {
    title: 'The land ships with it',
    body: <>Terrain, water, every road and track — a real survey of the vale, inside the package. <code>{'<MapCanvas />'}</code> and a key renders all of it. No tile server, nothing to fetch.</>,
  },
  {
    title: 'Ways through the valley',
    body: <>Point to a place and the map finds the road — weighted by what each track is actually like to travel, not by how straight it looks on paper.</>,
  },
  {
    title: 'Old walking routes',
    body: <>Three trails from the warden's round to the long silence, each with its difficulty and its true measured length, drawn as paths rather than roads.</>,
  },
  {
    title: 'Something waits there',
    body: <>Side-quests bound to real ground. Stand inside one and it opens — a stone with two dates on it, a kitchen that keeps a lamp lit, a well that was never there.</>,
  },
  {
    title: 'Lit in an instant',
    body: <>~320 KB of surveyed land, cut from a 24 MB extract. The vale appears at once instead of arriving in pieces.</>,
  },
  {
    title: 'Passage and provision',
    body: <>Stables offer <b>Book on Rentie</b>, kitchens offer <b>Order Now</b> through Owlit — straight from the listing, no integration work.</>,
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
