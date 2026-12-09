// JustTheRecipe — profile allergen exclusions (v7)
// ---------------------------------------------------------------
// Shared by account.html (the setting UI) and index.html (applies
// the signed-in user's exclusions on load). Vanilla JS, no build
// step. Load after the Supabase CDN client + js/supabase-config.js.
//
// The setting lives in public.profiles.allergen_exclusions (text[],
// FDA Big 9 lowercase strings — see supabase-v7-ddl.sql). The
// profiles row may not exist yet (no signup-to-profile trigger), so
// saves upsert on the user id; the owner-only RLS policies in
// supabase-schema.sql already cover select/insert/update/delete.
//
// Signed out (or no Supabase client): loadProfileExclusions resolves
// null and saveProfileExclusions resolves false; nothing is sent
// anywhere. All failures degrade silently — the page never blocks
// or errors on the setting.
(function () {
  'use strict';

  var ALLERGENS = ['milk', 'egg', 'fish', 'shellfish', 'tree nuts',
                   'peanuts', 'wheat', 'soy', 'sesame'];
  var client = null;
  var userPromise = null;

  function getClient() {
    if (client) return client;
    try {
      if (window.supabase && window.SUPABASE_URL && window.SUPABASE_URL.indexOf('https://') === 0
          && window.SUPABASE_ANON_KEY && window.SUPABASE_ANON_KEY.length > 20) {
        client = window.supabase.createClient(window.SUPABASE_URL, window.SUPABASE_ANON_KEY);
      }
    } catch (e) { client = null; }
    return client;
  }

  function getUser() {
    if (userPromise) return userPromise;
    var c = getClient();
    if (!c) return Promise.resolve(null);
    userPromise = c.auth.getSession().then(function (res) {
      return (res.data && res.data.session && res.data.session.user) || null;
    }, function () { return null; });
    return userPromise;
  }

  // Keep only valid Big 9 strings, de-duplicated, in canonical order.
  function validAllergens(list) {
    var out = [];
    (Array.isArray(list) ? list : []).forEach(function (a) {
      if (ALLERGENS.indexOf(a) !== -1 && out.indexOf(a) === -1) out.push(a);
    });
    return out;
  }

  // Signed out -> null. Signed in -> the saved exclusions ([]) when
  // there is no row yet or nothing saved.
  function loadProfileExclusions() {
    return getUser().then(function (user) {
      if (!user) return null;
      var c = getClient();
      return c.from('profiles').select('allergen_exclusions').eq('id', user.id).maybeSingle()
        .then(function (res) {
          if (res.error || !res.data) return [];
          return validAllergens(res.data.allergen_exclusions);
        }, function () { return []; });
    });
  }

  // Upsert: creates the profiles row when sign-up never made one.
  // Signed out -> false. Returns true only when the write succeeded.
  function saveProfileExclusions(list) {
    var clean = validAllergens(list);
    return getUser().then(function (user) {
      if (!user) return false;
      var c = getClient();
      return c.from('profiles')
        .upsert({ id: user.id, allergen_exclusions: clean }, { onConflict: 'id' })
        .then(function (res) { return !res.error; }, function () { return false; });
    });
  }

  // Keep the cached user fresh across sign-in / sign-out.
  try {
    var c0 = getClient();
    if (c0) c0.auth.onAuthStateChange(function () { userPromise = null; });
  } catch (e) {}

  window.JTRAllergens = {
    ALLERGENS: ALLERGENS,
    getUser: getUser,
    loadProfileExclusions: loadProfileExclusions,
    saveProfileExclusions: saveProfileExclusions
  };
})();
