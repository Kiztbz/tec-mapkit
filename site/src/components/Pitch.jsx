export default function Pitch() {
  return (
    <section className="pitch">
      <h2>Why it exists</h2>
      <p>
        Consumer map SDKs are billed per request and boxed into someone else's aesthetic.
        This one is the opposite: MIT-licensed, one npm install, styled dark by default,
        and the data plane is whatever GeoJSON you point at it. If you can host a static
        file, you can ship a map.
      </p>
      <p>
        Distance and travel-time work along real roads — most SDKs charge for that as a
        separate directions API. Here it's <code>engine.route(from, to)</code>, computed
        in the browser from the same basemap you're already rendering.
      </p>
    </section>
  );
}
