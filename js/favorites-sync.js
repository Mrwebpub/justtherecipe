// JustTheRecipe — favorites sync (v6)
// ---------------------------------------------------------------
// Shared by detail pages (via recipe-detail.js), My Kitchen, and
// the homepage. Vanilla JS, no build step. Load after the Supabase
// CDN client + js/supabase-config.js.
//
// localStorage `jtr_favorites` stays the fast local cache. When the
// user is signed in, the Supabase `favorites` table (owner-only RLS,
// unique per user+recipe) is the source of truth:
//   - syncFromCloud(): union of account favorites + local cache; any
//     local-only ids are pushed up (upsert, so a second device
//     pushing the same id first is harmless); the union is saved
//     locally and returned.
//   - addToCloud(id) / removeFromCloud(id): best-effort single-row
//     writes for the Favorite toggle and the Kitchen Save/Remove
//     buttons.
// Signed out (or no Supabase client): every call resolves with the
// local set and nothing is sent anywhere. All failures degrade to
// local-only — the page never blocks or errors on the sync.
(function () {
  'use strict';

  var FAV_KEY = 'jtr_favorites';
  var client = null;
  var userPromise = null;

  function getLocal() {
    try {
      var v = JSON.parse(localStorage.getItem(FAV_KEY) || '[]');
      return Array.isArray(v) ? v.filter(function (x) { return typeof x === 'string'; }) : [];
    } catch (e) { return []; }
  }
  function setLocal(ids) {
    try { localStorage.setItem(FAV_KEY, JSON.stringify(ids || [])); } catch (e) { /* private mode */ }
  }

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

  function syncFromCloud() {
    var local = getLocal();
    return getUser().then(function (user) {
      if (!user) return local;
      var c = getClient();
      return c.from('favorites').select('recipe_id').eq('user_id', user.id)
        .then(function (res) {
          if (res.error) return local;
          var cloud = (res.data || []).map(function (r) { return r.recipe_id; });
          var merged = [], seen = {};
          local.concat(cloud).forEach(function (id) {
            if (typeof id === 'string' && id && !seen[id]) { seen[id] = true; merged.push(id); }
          });
          setLocal(merged);
          var toPush = merged.filter(function (id) { return cloud.indexOf(id) === -1; });
          if (toPush.length) {
            var rows = toPush.map(function (id) { return { user_id: user.id, recipe_id: id }; });
            c.from('favorites').upsert(rows, { onConflict: 'user_id,recipe_id' })
              .then(function () {}, function () {});
          }
          return merged;
        }, function () { return local; });
    });
  }

  function addToCloud(id) {
    return getUser().then(function (user) {
      if (!user || !id) return false;
      var c = getClient();
      return c.from('favorites')
        .upsert({ user_id: user.id, recipe_id: id }, { onConflict: 'user_id,recipe_id' })
        .then(function (res) { return !res.error; }, function () { return false; });
    });
  }

  function removeFromCloud(id) {
    return getUser().then(function (user) {
      if (!user || !id) return false;
      var c = getClient();
      return c.from('favorites').delete().eq('user_id', user.id).eq('recipe_id', id)
        .then(function (res) { return !res.error; }, function () { return false; });
    });
  }

  // Keep the cached user fresh across sign-in / sign-out.
  try {
    var c0 = getClient();
    if (c0) c0.auth.onAuthStateChange(function () { userPromise = null; });
  } catch (e) {}

  window.JTRFavorites = {
    getLocal: getLocal,
    setLocal: setLocal,
    getUser: getUser,
    syncFromCloud: syncFromCloud,
    addToCloud: addToCloud,
    removeFromCloud: removeFromCloud
  };
})();
