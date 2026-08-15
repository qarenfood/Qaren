// Custom Expo config plugin: installed-app detection for click-out.
//
// Qaren's core metric is the click-out to a delivery platform. Before we hand a
// user off we call Linking.canOpenURL('<scheme>://') to detect whether they
// actually have that app installed and deep-link if so, web-fallback if not.
// That check does NOT work by default:
//   - iOS requires each scheme listed in LSApplicationQueriesSchemes, or
//     canOpenURL returns false even when the app is installed.
//   - Android 11+ (API 30) hides other packages unless you declare a <queries>
//     block; without it canOpenURL always returns false.
// Both are native manifest changes, so they must be baked into binary #1 —
// adding a scheme later costs a full store-review cycle.
//
// This plugin is the single source of truth for the scheme list, driving both
// platforms from DELIVERY_APP_SCHEMES below.
//
// ─────────────────────────────────────────────────────────────────────────────
// TODO(before first `eas build`): replace every placeholder below with the
// delivery app's REAL URL scheme, verified on a physical device (install the
// app, confirm `<scheme>://` opens it). A wrong scheme fails silently —
// canOpenURL returns false and that platform never registers as installed,
// which corrupts the counterfactual click-out data the partnership pitch rests
// on. Do not guess these. The values here are deliberately obvious placeholders
// so a stray one is caught in review rather than shipped.
// ─────────────────────────────────────────────────────────────────────────────

const { withInfoPlist, withAndroidManifest } = require('expo/config-plugins');

/** @type {string[]} One entry per delivery platform Qaren compares. */
const DELIVERY_APP_SCHEMES = [
  'todo-talabat', // TODO verify on device — Talabat
  'todo-keeta', // TODO verify on device — Keeta
  'todo-deliveroo', // TODO verify on device — Deliveroo
  'todo-noon', // TODO verify on device — Noon Food
  'todo-careem', // TODO verify on device — Careem Food
  'todo-smiles', // TODO verify on device — Smiles
];

/** iOS: expose the schemes to Linking.canOpenURL via LSApplicationQueriesSchemes. */
const withIosQueriedSchemes = (config) =>
  withInfoPlist(config, (cfg) => {
    const existing = cfg.modResults.LSApplicationQueriesSchemes ?? [];
    cfg.modResults.LSApplicationQueriesSchemes = Array.from(
      new Set([...existing, ...DELIVERY_APP_SCHEMES])
    );
    return cfg;
  });

/** Android 11+: declare an intent query per scheme so canOpenURL can see the app. */
const withAndroidQueriedSchemes = (config) =>
  withAndroidManifest(config, (cfg) => {
    const manifest = cfg.modResults.manifest;
    const queries = manifest.queries?.[0] ?? {};
    const intents = queries.intent ?? [];

    for (const scheme of DELIVERY_APP_SCHEMES) {
      intents.push({
        action: [{ $: { 'android:name': 'android.intent.action.VIEW' } }],
        data: [{ $: { 'android:scheme': scheme } }],
      });
    }

    queries.intent = intents;
    manifest.queries = [queries];
    return cfg;
  });

/** Combined plugin: applies the scheme list to both platforms. */
const withAppDetection = (config) =>
  withAndroidQueriedSchemes(withIosQueriedSchemes(config));

module.exports = withAppDetection;
