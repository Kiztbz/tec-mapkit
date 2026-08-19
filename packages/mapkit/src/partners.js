/**
 * Partner actions on a listing's info card.
 *
 * A listing's category decides which call-to-action it gets: scooter rentals
 * book through Rentie, restaurants order through Owlit. The mapping lives
 * here rather than in the card so it can be overridden per-integration
 * without touching the component, and so the category matching is defined in
 * one place.
 *
 * Each listing resolves its link in two steps:
 *
 *   1. An explicit URL on the listing itself (`rentieUrl`, `owlitUrl`), set
 *      when a business has a real partner page. Always wins.
 *   2. The partner's `url(listing)` template otherwise, so a listing with no
 *      explicit link still gets a sensible search-by-name landing page.
 *
 * Anything with no matching category simply gets no button — a card with an
 * irrelevant action on it is worse than a card without one.
 */

const slug = (s) => String(s ?? '').toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/**
 * Category matching is substring-based and case-insensitive because these
 * come from hand-authored data: "Scooty", "Scooter Rental" and "Two-Wheeler
 * Rentals" are all the same thing to whoever typed them, and an exact-match
 * table would silently drop the CTA on a listing that looks correct.
 */
export const DEFAULT_PARTNERS = [
  {
    id: 'rentie',
    label: 'Book on Rentie',
    /** Scooters, bikes, and anything else rented by the hour. */
    match: ['scooty', 'scooter', 'rental', 'rentals', 'rent', 'two-wheeler', 'bike'],
    linkField: 'rentieUrl',
    url: (listing) =>
      `https://rentie.in/book?ref=tec-mapkit&place=${encodeURIComponent(listing.id ?? slug(listing.label))}`,
  },
  {
    id: 'owlit',
    label: 'Order Now',
    match: ['restaurant', 'food', 'cafe', 'café', 'canteen', 'dhaba', 'bakery', 'mess', 'eatery'],
    linkField: 'owlitUrl',
    url: (listing) =>
      `https://owlit.in/order?ref=tec-mapkit&place=${encodeURIComponent(listing.id ?? slug(listing.label))}`,
  },
];

/**
 * The partner action for a listing, or `null`.
 *
 * @param {object} listing  A marker-click payload: `{ id, label, category, meta }`.
 * @param {Array}  [partners] Overrides `DEFAULT_PARTNERS`.
 * @returns {{id: string, label: string, href: string}|null}
 */
export function partnerAction(listing, partners = DEFAULT_PARTNERS) {
  const category = String(listing?.category ?? '').toLowerCase();
  if (!category) return null;

  const partner = partners.find(p => p.match.some(m => category.includes(m)));
  if (!partner) return null;

  // Extra fields off a listing arrive under `meta` from a marker click, but
  // callers also pass raw listings around — accept either shape.
  const explicit = listing?.[partner.linkField] ?? listing?.meta?.[partner.linkField];
  const href = explicit || partner.url(listing);
  if (!href) return null;

  return { id: partner.id, label: partner.label, href: String(href) };
}
