import { createClient } from '@supabase/supabase-js';

import type { Database } from '@/lib/database.types';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const publishableKey = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

// Env vars are typed `string | undefined`. Failing loudly here beats a `!`
// assertion that turns a missing .env into an opaque 401 at the first query.
if (!url || !publishableKey) {
  throw new Error(
    'Missing EXPO_PUBLIC_SUPABASE_URL or EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY. ' +
      'Copy mobile/.env.example to mobile/.env, then restart Metro with `npm start -- --clear` ' +
      '(env vars are inlined at bundle time, so a hot reload will not pick them up).',
  );
}

// The <Database> type argument is what makes every query type-checked against
// the generated schema. Without it this still compiles and runs — and returns
// `any` from every call, silently.
export const supabase = createClient<Database>(url, publishableKey, {
  auth: {
    // No auth yet, and no AsyncStorage (a native module) to persist to.
    persistSession: false,
    autoRefreshToken: false,
    // Browser-only: reads OAuth tokens out of window.location. React Native
    // has no URL bar.
    detectSessionInUrl: false,
  },
});
