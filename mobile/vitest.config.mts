import { configDefaults, defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // Only the pure modules. Anything importing react-native needs a different
    // runner (jest-expo or a RN-aware environment) — deliberately not set up,
    // because src/lib/compare/ has no React Native imports by design.
    include: ['src/**/*.test.ts'],
    // `*.integration.test.ts` also matches the pattern above, and those hit the
    // network. Keep the default suite offline, fast and deterministic; run them
    // with `npm run test:integration`.
    exclude: [...configDefaults.exclude, '**/*.integration.test.ts'],
  },
  resolve: {
    // Vitest does NOT read `paths` from tsconfig.json. Without this alias,
    // `@/lib/compare` type-checks fine and then fails at runtime with an
    // unresolved import. Keep in sync with tsconfig.json.
    alias: { '@': new URL('./src', import.meta.url).pathname },
  },
});
