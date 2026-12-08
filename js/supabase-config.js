// JustTheRecipe — Supabase config
// ---------------------------------------------------------------
// Fill these in once the Supabase project exists (project URL and
// public anon key from Project Settings > API in the Supabase
// dashboard). Until then the placeholders below stay in place and
// account.html keeps its login forms disabled — login activates
// automatically the moment real values are pasted here.
// Never put the service_role (secret) key in this file: it is only
// for server-side use and must never ship to the browser.
// This is a classic script (not an ES module): values are attached
// to `window` so a plain <script src="js/supabase-config.js"> works.
const SUPABASE_URL = 'PASTE_SUPABASE_URL_HERE';
const SUPABASE_ANON_KEY = 'PASTE_SUPABASE_ANON_KEY_HERE';
window.SUPABASE_URL = SUPABASE_URL;
window.SUPABASE_ANON_KEY = SUPABASE_ANON_KEY;
