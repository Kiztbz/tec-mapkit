/**
 * The public demo key.
 *
 * Committed on purpose. This is the publishable half of the model — the same
 * shape as a Mapbox public token: it ships in the bundle of the site it
 * licenses, and it is safe there because it carries its own restrictions.
 * It is bound to the demo's domains and expires in a year, so lifting it out
 * of this page buys nothing beyond a map on localhost.
 *
 * Keys are signed, not secret. The private key that mints them never leaves
 * the issuer, so a key in a bundle cannot be edited into a different
 * customer, a later expiry or another domain — the signature stops
 * verifying. See packages/mapkit/src/license.js.
 */
export const DEMO_KEY =
  'mk_live_eyJjIjoidGVjLW1hcGtpdCBwdWJsaWMgZGVtbyIsImQiOlsidGVjLW1hcGtpdC5kZXYiLCJ0ZWMtbWFwa2l0LnZlcmNlbC5hcHAiLCJnaXRodWIuaW8iXSwicCI6InBybyIsImV4cCI6MTgxNzg4NjE2OX0.-1JUV0uQSLCFwF5Xk0gx3_qwaqMhG1xoZj5LZkF_uqkd7036-p8A52z7jMy96dITWzR8lKZE2CQMOcstOOYMlA';
