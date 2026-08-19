const CONTACT = 'mailto:hello@tec-mapkit.dev?subject=tec-mapkit%20licence';

const TIERS = [
  {
    id: 'evaluation',
    name: 'Wayfarer',
    price: 'Free',
    cadence: '14-day passage',
    blurb: 'A season’s passage. Build the whole integration before you commit to anything.',
    features: [
      'The full map — nothing is held back',
      'Directions, districts, listings',
      'Valid on localhost and one domain',
      'Expires after 14 days',
    ],
    cta: 'Ask for passage',
  },
  {
    id: 'product',
    name: 'Cartographer',
    price: '₹24,000',
    cadence: 'per year, per product',
    blurb: 'For one work. The road most take.',
    featured: true,
    features: [
      'One product, unlimited domains you own',
      'Unlimited page loads — no per-request billing',
      'Map data updates for the licence term',
      'Email support',
    ],
    cta: 'Take the charter',
  },
  {
    id: 'campus',
    name: 'Keeper of the Vale',
    price: 'Send word',
    cadence: 'annual',
    blurb: 'Many works, your own districts and quests, or a valley surveyed to your own bounds.',
    features: [
      'Everything in Cartographer, across your whole estate',
      'Your own curated districts and listings',
      'A basemap clipped to your area',
      'Priority support',
    ],
    cta: 'Send word',
  },
];

export default function Pricing() {
  return (
    <section id="pricing" className="pricing">
      <div className="eyebrow">pricing</div>
      <h2>One key. The whole vale.</h2>
      <p className="pricing-lead">
        No free tier, and no half-lit version. Without a key the map renders nothing and takes
        nothing down the wire. With one you have the whole vale — the land, its districts, its
        listings, the trails and the quests — running inside your own application.
      </p>

      <div className="tiers">
        {TIERS.map((t) => (
          <div className={`tier${t.featured ? ' is-featured' : ''}`} key={t.id}>
            {t.featured && <div className="tier-flag">Most travelled</div>}
            <h3>{t.name}</h3>
            <div className="tier-price">
              <span className="tier-amount">{t.price}</span>
              <span className="tier-cadence">{t.cadence}</span>
            </div>
            <p className="tier-blurb">{t.blurb}</p>
            <ul className="tier-features">
              {t.features.map((f) => <li key={f}>{f}</li>)}
            </ul>
            <a className={`tier-cta${t.featured ? ' primary' : ''}`} href={CONTACT}>{t.cta}</a>
          </div>
        ))}
      </div>

      <div className="pricing-notes">
        <div>
          <h4>No tolls on the road</h4>
          <p>
            The land travels with your application. Nothing is requested from us while it runs, so
            traffic costs you nothing and no outage of ours can darken your map.
          </p>
        </div>
        <div>
          <h4>A charter, sealed</h4>
          <p>
            A key is a signed charter naming your house, your domains and its term. It travels in
            your bundle like any publishable token — and cannot be altered into a longer term
            or another domain without breaking the seal.
          </p>
        </div>
        <div>
          <h4>When the charter lapses</h4>
          <p>
            What you have already shipped runs until the term ends, then the map stops and says
            plainly why. Nothing phones home in between, so renewing is the only thing that
            ever changes.
          </p>
        </div>
      </div>
    </section>
  );
}
