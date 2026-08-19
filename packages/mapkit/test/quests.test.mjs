/**
 * node test/quests.test.mjs
 *
 * Trails, geofenced quests, and the partner call-to-actions on the info card.
 */
import { campusTrails, campusQuests } from '../src/campus.js';
import { partnerAction, DEFAULT_PARTNERS } from '../src/partners.js';
import { haversineDistance, pathLength } from '../src/geo.js';
import { MapEngine } from '../src/engine.js';

let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => {
  if (cond) { pass++; console.log('  PASS', name); }
  else { fail++; console.log('  FAIL', name, extra); }
};

/** Metres north, as a latitude delta. Good enough for placing test fixes. */
const northOf = ({ lng, lat }, metres) => [lng, lat + metres / 111320];

console.log('trails:');
ok('is a FeatureCollection', campusTrails.type === 'FeatureCollection');
ok('demo trails are present', campusTrails.features.length >= 3, String(campusTrails.features.length));
ok('every trail is a LineString of 2+ points',
  campusTrails.features.every(f => f.geometry.type === 'LineString' && f.geometry.coordinates.length >= 2));
ok('every trail has a difficulty the style can colour',
  campusTrails.features.every(f => ['easy', 'moderate', 'hard'].includes(f.properties.difficulty)));
ok('every trail has an id, name and colour',
  campusTrails.features.every(f => f.properties.id && f.properties.name && /^#[0-9A-Fa-f]{6}$/.test(f.properties.color)));
ok('trail ids are unique',
  new Set(campusTrails.features.map(f => f.properties.id)).size === campusTrails.features.length);
/* Distance is generated from the geometry rather than hand-typed, so it can
 * never disagree with the line it describes — assert that it actually does. */
ok('distanceMeters matches the geometry it describes',
  campusTrails.features.every(f =>
    Math.abs(f.properties.distanceMeters - pathLength(f.geometry.coordinates)) < 1),
  'a hand-edited distance would drift from the line');
ok('trails have real length', campusTrails.features.every(f => f.properties.distanceMeters > 100));

console.log('quest data:');
ok('demo quests are present', campusQuests.length >= 3, String(campusQuests.length));
ok('every quest has an id, name and prompt',
  campusQuests.every(q => q.id && q.name && q.prompt));
/* Below ~20 m a geofence is smaller than the GPS error that has to land
 * inside it, so it would mostly never fire. */
ok('every radius is usable against real GPS drift',
  campusQuests.every(q => q.radius >= 20 && q.radius <= 1000),
  JSON.stringify(campusQuests.map(q => q.radius)));
ok('quest ids are unique', new Set(campusQuests.map(q => q.id)).size === campusQuests.length);

console.log('geofence behaviour:');
{
  const engine = new MapEngine({ container: {} });
  await engine._resolveBasemap();

  const events = [];
  engine.on('quest:enter', q => events.push(['enter', q.id]));
  engine.on('quest:leave', q => events.push(['leave', q.id]));

  const quest = engine._quests[0];

  engine.updatePosition([quest.lng, quest.lat]);
  ok('standing on a quest activates it', events.length === 1 && events[0][0] === 'enter');
  ok('...and it reports as active', engine.getQuests().find(q => q.id === quest.id).active === true);

  events.length = 0;
  engine.updatePosition([quest.lng, quest.lat]);
  engine.updatePosition([quest.lng, quest.lat]);
  ok('staying put does not re-fire', events.length === 0, JSON.stringify(events));

  /*
   * Hysteresis. A consumer GPS fix wanders tens of metres while standing
   * still, so a single threshold makes a quest fire/unfire repeatedly at the
   * boundary — as a UI, a card flickering in and out. Enter at the radius,
   * leave only 25% past it.
   */
  events.length = 0;
  engine.updatePosition(northOf(quest, quest.radius * 1.1));
  ok('a fix just outside the radius does NOT drop an active quest',
    events.length === 0, JSON.stringify(events));

  engine.updatePosition(northOf(quest, quest.radius * 1.4));
  ok('...but leaving properly does', events.length === 1 && events[0][0] === 'leave');
  ok('...and it stops reporting as active', engine.getQuests().find(q => q.id === quest.id).active === false);

  events.length = 0;
  engine.updatePosition(northOf(quest, quest.radius * 1.1));
  ok('re-entering from the dead band does not re-activate (it is outside the radius)',
    events.length === 0);
  engine.updatePosition(northOf(quest, quest.radius * 0.9));
  ok('crossing back inside the radius re-activates', events.length === 1 && events[0][0] === 'enter');

  events.length = 0;
  engine.updatePosition([0, 0]);
  ok('a position far from everything clears active quests', events.some(e => e[0] === 'leave'));
  ok('...leaving none active', engine.getQuests().every(q => !q.active));

  engine.updatePosition([quest.lng, quest.lat]);
  engine.resetQuests();
  ok('resetQuests() deactivates without emitting', engine.getQuests().every(q => !q.active));

  const before = events.length;
  engine.updatePosition([Number.NaN, 30.4]);
  ok('a garbage fix is ignored rather than throwing', events.length === before);
}

console.log('quest reachability:');
{
  const engine = new MapEngine({ container: {} });
  await engine._resolveBasemap();
  /* A quest nobody can walk to is a quest that never fires. Each one has to
   * sit near enough to the road network to be reachable. */
  for (const quest of engine._quests) {
    const route = engine.route([engine.options.center[0], engine.options.center[1]], [quest.lng, quest.lat]);
    ok(`"${quest.name}" is reachable from the campus centre`, route !== null,
      'no route — the quest sits too far from any road to be walked to');
  }
}

console.log('trail geometry vs quests:');
{
  /* The trailhead quest should sit on its trail, or checking in at the
   * trailhead means standing somewhere the trail isn't. */
  const trailhead = campusQuests.find(q => q.id === 'ridge-trailhead');
  const loop = campusTrails.features.find(f => f.properties.id === 'bidholi-ridge-loop');
  if (trailhead && loop) {
    const start = loop.geometry.coordinates[0];
    const distance = haversineDistance([trailhead.lng, trailhead.lat], start);
    ok('the trailhead quest sits on its trail head', distance <= trailhead.radius,
      `${Math.round(distance)}m from the start, radius ${trailhead.radius}m`);
  }
}

console.log('partner actions:');
{
  const listing = (category, extra = {}) => ({ id: 'x', label: 'Test', category, ...extra });

  ok('a restaurant gets Order Now', partnerAction(listing('Restaurant')).label === 'Order Now');
  ok('...pointing at owlit', partnerAction(listing('Restaurant')).href.includes('owlit'));
  ok('a cafe counts as a restaurant', partnerAction(listing('Cafe'))?.id === 'owlit');
  ok('a canteen does too', partnerAction(listing('Canteen'))?.id === 'owlit');

  ok('a scooty rental gets Book on Rentie', partnerAction(listing('Scooty Rental')).label === 'Book on Rentie');
  ok('...pointing at rentie', partnerAction(listing('Scooty Rental')).href.includes('rentie'));
  /* Categories are hand-authored, so matching is substring-based — an
   * exact-match table would silently drop the button on a listing that looks
   * perfectly correct to whoever typed it. */
  ok('"Two-Wheeler Rentals" matches too', partnerAction(listing('Two-Wheeler Rentals'))?.id === 'rentie');
  ok('matching ignores case', partnerAction(listing('SCOOTER HIRE'))?.id === 'rentie');

  ok('an unrelated category gets no button', partnerAction(listing('Library')) === null);
  ok('no category gets no button', partnerAction({ id: 'x', label: 'Test' }) === null);
  ok('a null listing is handled', partnerAction(null) === null);

  ok('an explicit URL on the listing wins',
    partnerAction(listing('Restaurant', { owlitUrl: 'https://owlit.in/custom' })).href === 'https://owlit.in/custom');
  /* Marker clicks hand extra fields back under `meta`, so the resolver has to
   * look there as well as on the listing itself. */
  ok('...including one arriving via meta, as a marker click delivers it',
    partnerAction({ id: 'x', label: 'T', category: 'Scooty', meta: { rentieUrl: 'https://rentie.in/custom' } }).href
      === 'https://rentie.in/custom');

  ok('the id is url-encoded, so a listing id can never break the link',
    partnerAction({ id: 'a b&c', label: 'T', category: 'Cafe' }).href.includes('a%20b%26c'));

  ok('custom partners replace the defaults',
    partnerAction(listing('Library'), [{ id: 'lib', label: 'Reserve', match: ['library'], linkField: 'libUrl', url: () => 'https://x' }])
      ?.label === 'Reserve');
  ok('DEFAULT_PARTNERS covers both partners', DEFAULT_PARTNERS.length === 2);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
