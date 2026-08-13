// `loadEnv` comes from vite itself — vitest/config re-exports defineConfig but
// not this. vite is guaranteed present wherever vitest runs.
import { loadEnv } from 'vite';
import { defineConfig } from 'vitest/config';

/**
 * Live integration checks. NOT part of `npm run test`.
 *
 * These hit the real Supabase project over the network, so they need
 * credentials and they fail when the catalogue changes — which is the point.
 * The default suite stays offline, fast and deterministic.
 *
 * `loadEnv` is explicit rather than relying on Vite's default `VITE_` prefix,
 * because the app's variables are `EXPO_PUBLIC_`-prefixed. Injecting them via
 * `test.env` means `src/lib/supabase.ts` reads them from `process.env` exactly
 * as it does in the app, with no test-only branch in production code.
 */
export default defineConfig(({ mode }) => ({
  test: {
    include: ['src/**/*.integration.test.ts'],
    env: loadEnv(mode, process.cwd(), 'EXPO_PUBLIC_'),
    testTimeout: 30_000,
  },
  resolve: {
    alias: { '@': new URL('./src', import.meta.url).pathname },
  },
}));
