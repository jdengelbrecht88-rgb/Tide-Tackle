/**
 * Cloud sync settings (Supabase).
 *
 * Paste your project's values here (Supabase dashboard -> Project Settings ->
 * API): the Project URL and the "anon" / publishable key. Both are designed
 * to be public; the database's row-level security (supabase/001_private_sync.sql)
 * is what keeps each person's data private.
 *
 * NEVER put the "service_role" / secret key here or anywhere in the app.
 *
 * Leave them empty and the app works exactly as before, with no sign-in.
 * For local testing you can instead set VITE_SUPABASE_URL and
 * VITE_SUPABASE_ANON_KEY in .env.local.
 */
const PROJECT_URL = 'https://hmtckiydouiqdhluhijt.supabase.co';
const ANON_KEY = 'sb_publishable_O2c-0JAg23pPkgXcHXmIJA_SQAshUV-';

export const SUPABASE_URL: string = import.meta.env.VITE_SUPABASE_URL || PROJECT_URL;
export const SUPABASE_ANON_KEY: string = import.meta.env.VITE_SUPABASE_ANON_KEY || ANON_KEY;
export const cloudConfigured = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
