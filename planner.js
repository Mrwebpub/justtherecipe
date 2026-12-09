// JustTheRecipe — Weekly Meal Planner (v7)
// ---------------------------------------------------------------
// Vanilla JS, no build step. Load after the Supabase CDN client +
// js/supabase-config.js (both optional — everything works local-only).
//
// Data model — localStorage `jtr_week_plan`:
//   { version: 1,
//     days: { mon: [recipeId, ...], tue: [], ..., sun: [] },
//     checked: { "<name>|<unit>": true, "pair|<drink>": true },
//     moved:   { "<name>|<unit>": "pantry" | "tobuy" },
//     updated: "<ISO timestamp>" }
// `checked` is the crossed-off state (persists across refreshes).
// `moved` is the user's Pantry <-> To Buy override for an item.
// Both are keyed by the grouping key (name + unit), so they survive
// a re-generated list as long as the item is still in the week.
//
// Signed-in users: the plan also syncs to Supabase `public.meal_plans`
// (one row per day+recipe). localStorage is the cache; the account
// copy is the source of truth on sign-in. Checked/moved state is
// local-only — the table has no columns for it. If the meal_plans
// grant is missing the API answers 401 and the page degrades to
// local-only with a note; it never blocks or errors.
// First load only: if `jtr_week_plan` is empty but My Kitchen's older
// `jtr_planner` ({day: recipeId}) exists, it is imported once.
//
// Shopping list: ingredient lines are parsed and grouped by
// (normalized name, unit); amounts add up only when the unit matches.
// Nothing is ever invented: a line with no usable quantity stays
// quantity-less, and lines whose units differ stay separate.
// Pantry classification is a keyword list over the normalized name
// (see PANTRY_PHRASES); the user can move any item between sections.
// Pairings come from the compact planner-pairings.json index
// (built from pairings-v2.json by files/build_planner_pairings.py):
// 4 slots — cold non-alcoholic, cold alcoholic, warm non-alcoholic,
// warm alcoholic — filled from the week's recipes' own pairings,
// spread across recipes first, then filled from anywhere. A slot
// that cannot be filled is left out, never invented.
(function () {
  'use strict';

  var PLAN_KEY = 'jtr_week_plan';
  var OLD_PLAN_KEY = 'jtr_planner';
  var DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
  var DAY_NAMES = { mon: 'Monday', tue: 'Tuesday', wed: 'Wednesday',
    thu: 'Thursday', fri: 'Friday', sat: 'Saturday', sun: 'Sunday' };
  var DATA_URLS = ['js/recipes.json', '/deploy_me/js/recipes.json', './recipes.json'];
  var PAIRING_URLS = ['js/planner-pairings.json', '/js/planner-pairings.json', './planner-pairings.json'];
  var SAMPLE_WEEK = {
    mon: ['lentil-soup'], tue: ['slow-cooker-taco-soup'],
    wed: ['instant-pot-potato-leek-soup'], thu: ['hearty-black-bean-soup'],
    fri: ['minestrone-soup'], sat: ['sausage-white-bean-and-kale-soup'],
    sun: ['zuppa-toscana']
  };

  // ---------- small helpers ----------
  function $(id) { return document.getElementById(id); }
  function escapeHtml(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function loadJson(key, fallback) {
    try { var v = JSON.parse(localStorage.getItem(key) || 'null'); return v == null ? fallback : v; }
    catch (e) { return fallback; }
  }
  function saveJson(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* private mode */ }
  }

  // ---------- ingredient parsing (mirrors planner/ingredient_logic.py) ----------
  var UNITS = ['lb', 'lbs', 'pound', 'pounds', 'oz', 'ounce', 'ounces', 'g', 'gram', 'grams', 'kg',
    'cup', 'cups', 'tbsp', 'tablespoon', 'tablespoons', 'tsp', 'teaspoon', 'teaspoons',
    'ml', 'l', 'liter', 'liters', 'clove', 'cloves', 'slice', 'slices', 'can', 'cans',
    'bunch', 'bunches', 'sprig', 'sprigs', 'stalk', 'stalks', 'head', 'heads',
    'piece', 'pieces', 'package', 'packages', 'bag', 'bags', 'jar', 'jars',
    'bottle', 'bottles', 'pinch', 'dash', 'stick', 'sticks', 'quart', 'quarts',
    'pint', 'pints', 'box', 'boxes'];
  var UNIT_SET = {};
  UNITS.forEach(function (u) { UNIT_SET[u] = true; UNIT_SET[u.replace(/s$/, '')] = true; });
  var AMT_RE = /^\s*(\d+\s+\d+\/\d+|\d+\/\d+|\d+(?:\.\d+)?)\s*/;
  var SIZE_WORDS = { 'small': 1, 'medium': 1, 'large': 1, 'extra-large': 1 };
  var SPICE_WORDS = ['cumin', 'coriander', 'cinnamon', 'turmeric', 'nutmeg', 'clove',
    'ginger', 'allspice', 'cardamom', 'mustard', 'paprika',
    'black pepper', 'white pepper', 'cayenne'];
  var CHEESE_WORDS = ['cheese', 'parmesan', 'mozzarella', 'cheddar', 'feta', 'gruyere',
    'gouda', 'provolone', 'asiago', 'pecorino', 'romano'];

  function singularizeUnit(u) {
    if (['oz', 'g', 'kg', 'ml', 'l', 'pinch', 'dash'].indexOf(u) !== -1) return u;
    if (/ies$/.test(u) && u.length > 3) return u.slice(0, -3) + 'y';
    if (/oes$/.test(u) && u.length > 3) return u.slice(0, -2);
    if (/s$/.test(u) && !/ss$/.test(u)) return u.slice(0, -1);
    return u;
  }
  function singularize(name) {
    var words = name.split(' ');
    if (!words.length) return name;
    var last = words[words.length - 1];
    if (last === 'leaves') last = 'leaf';
    else if (last === 'loaves') last = 'loaf';
    else if (/ies$/.test(last) && last.length > 3) last = last.slice(0, -3) + 'y';
    else if (/oes$/.test(last) && last.length > 3) last = last.slice(0, -2);
    else if (/s$/.test(last) && !/ss$/.test(last) && !/us$/.test(last) && !/is$/.test(last) && last.length > 2) last = last.slice(0, -1);
    words[words.length - 1] = last;
    return words.join(' ');
  }
  function parseAmount(frac) {
    var parts = frac.trim().split(/\s+/);
    var total = 0, ok = true;
    parts.forEach(function (p) {
      if (p.indexOf('/') !== -1) {
        var nd = p.split('/');
        var n = parseFloat(nd[0]), d = parseFloat(nd[1]);
        if (isNaN(n) || isNaN(d) || !d) { ok = false; return; }
        total += n / d;
      } else {
        var v = parseFloat(p);
        if (isNaN(v)) { ok = false; return; }
        total += v;
      }
    });
    return ok ? total : null;
  }
  // Returns {amount|null, unit, name} or null when the line is unusable.
  function parseLine(ing) {
    var text, qty = null;
    if (typeof ing === 'string') { text = ing; }
    else if (ing && typeof ing === 'object') {
      qty = ing.qty == null ? null : parseFloat(ing.qty);
      if (isNaN(qty)) qty = null;
      text = ing.unit || ing.name || '';
      if (typeof text !== 'string') text = String(text);
    } else return null;
    text = text.trim();
    if (!text) return null;
    var amt = null, rest = text;
    var m = AMT_RE.exec(text);
    if (m) { amt = parseAmount(m[1]); rest = text.slice(m[0].length).trim(); }
    var unit = '';
    var w = rest.split(' ');
    if (w.length && UNIT_SET[(w[0] || '').toLowerCase()]) {
      unit = singularizeUnit(w[0].toLowerCase());
      rest = w.slice(1).join(' ').trim();
    }
    // Keep a leading can size: 'can (15 oz) diced tomatoes' must not
    // merge with a 28 oz can of the same thing.
    var sizeNote = '';
    var sm = /^\(\s*\d+(?:\.\d+)?\s*(?:oz|g|kg|lb|ml|l|cups?|tbsp|tsp)\s*\)/.exec(rest);
    if (sm) sizeNote = ' ' + sm[0];
    var name = rest.split(',')[0];
    name = name.replace(/\([^)]*\)/g, '').trim().toLowerCase();
    name = name.replace(/\s+/g, ' ');
    [[' tomatoes ', ' tomato '], [' potatoes ', ' potato '], [' onions ', ' onion '],
     [' peppers ', ' pepper '], [' carrots ', ' carrot '], [' beans ', ' bean ']
    ].forEach(function (pair) { name = name.split(pair[0]).join(pair[1]); });
    name = name.replace(/ with juices?$/, '');
    for (var i = 0; i < SPICE_WORDS.length; i++) {
      var sp = SPICE_WORDS[i];
      if (name === 'ground ' + sp || name.indexOf('ground ' + sp + ' ') === 0) {
        name = name.slice('ground '.length); break;
      }
    }
    var isCheese = CHEESE_WORDS.some(function (cw) { return name.indexOf(cw) !== -1; });
    if (isCheese) {
      ['grated ', 'shredded ', 'crumbled ', 'shaved ', 'sliced '].forEach(function (fw) {
        if (name.indexOf(fw) === 0) name = name.slice(fw.length);
      });
    }
    if (name.indexOf('freshly cracked ') === 0) name = name.slice('freshly cracked '.length);
    if (name.indexOf('freshly ground ') === 0) name = name.slice('freshly ground '.length);
    var parts = name.split(' ');
    if (parts.length && SIZE_WORDS[parts[0]]) parts = parts.slice(1);
    name = singularize(parts.join(' '));
    if (sizeNote) name = name + sizeNote;
    if (!name) return null;
    var total = null;
    if (qty != null && amt != null) total = qty * amt;
    else if (amt != null) total = amt;
    else if (qty != null) total = qty;
    return { amount: total, unit: unit, name: name };
  }

  // ---------- pantry classification ----------
  // Whole-word phrase match on the normalized name. Fresh-produce
  // exclusions win over any keyword ('bell peppers' contain "pepper"
  // but are fresh). Bare herb/ginger words only count in a dried or
  // ground form: 'fresh basil' is produce, 'dried basil' is pantry.
  var PANTRY_PHRASES = [
    'salt', 'pepper', 'sugar', 'flour', 'baking powder', 'baking soda', 'yeast',
    'cornstarch', 'oil', 'vinegar', 'soy sauce', 'worcestershire', 'hot sauce',
    'mustard', 'ketchup', 'mayonnaise', 'bbq sauce', 'honey', 'maple syrup',
    'molasses', 'jam', 'jelly', 'dried', 'powder', 'extract', 'flakes', 'stock',
    'broth', 'canned', 'tomato paste', 'tomato sauce', 'rice', 'pasta', 'penne',
    'spaghetti', 'noodle', 'lentil', 'chickpea', 'black bean', 'kidney bean',
    'cannellini bean', 'pinto bean', 'navy bean', 'oat', 'quinoa', 'couscous',
    'bulgur', 'farro', 'barley', 'breadcrumb', 'panko', 'coconut milk',
    'evaporated milk', 'wine', 'chocolate', 'cocoa', 'pecan', 'walnut', 'almond',
    'pistachio', 'cashew', 'hazelnut', 'sesame seed', 'chia seed', 'flaxseed',
    'raisin', 'cranberr', 'coconut', 'tortilla chip', 'cracker', 'bouillon',
    'fish sauce', 'oyster sauce', 'hoisin', 'teriyaki sauce', 'sriracha',
    'tahini', 'peanut butter', 'miso', 'curry paste', 'curry powder',
    'paprika', 'cumin', 'cinnamon', 'turmeric', 'coriander', 'nutmeg',
    'allspice', 'cardamom', 'clove', 'bay leaf'
  ];
  var HERB_WORDS = ['oregano', 'basil', 'rosemary', 'sage', 'dill', 'parsley', 'mint',
    'thyme', 'chive', 'ginger', 'marjoram', 'tarragon', 'lavender'];
  var DRIED_MARKERS = ['dried', 'ground', 'rubbed', 'crushed', 'flakes'];
  var FRESH_EXCLUDE = ['bell pepper', 'jalapeno', 'jalapeño', 'poblano', 'serrano',
    'habanero', 'chili pepper', 'green bean', 'wax bean', 'fresh '];
  function isPantry(name) {
    var i;
    for (i = 0; i < FRESH_EXCLUDE.length; i++) {
      if (name.indexOf(FRESH_EXCLUDE[i]) !== -1) return false;
    }
    var words = name.replace(/-/g, ' ').split(' ');
    var hasHerb = HERB_WORDS.some(function (h) { return words.indexOf(h) !== -1; });
    if (hasHerb) {
      if (DRIED_MARKERS.some(function (mk) { return name.indexOf(mk) !== -1; })) return true;
      return false;
    }
    for (i = 0; i < PANTRY_PHRASES.length; i++) {
      var ph = PANTRY_PHRASES[i];
      var re = new RegExp('(^|\\W)' + ph.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + 's?(\\W|$)');
      if (re.test(name)) return true;
    }
    return false;
  }

  // ---------- display ----------
  var UNIT_PLURAL = { cup: 'cups', can: 'cans', bunch: 'bunches', slice: 'slices',
    stalk: 'stalks', head: 'heads', piece: 'pieces', package: 'packages',
    bag: 'bags', jar: 'jars', bottle: 'bottles', stick: 'sticks',
    quart: 'quarts', pint: 'pints', box: 'boxes', clove: 'cloves', lb: 'lbs' };
  function fmtAmount(a) {
    if (a == null) return '';
    if (Math.abs(a - Math.round(a)) < 0.01) return String(Math.round(a));
    var fracs = [[1, 4, '¼'], [1, 3, '⅓'], [1, 2, '½'], [2, 3, '⅔'], [3, 4, '¾']];
    for (var i = 0; i < fracs.length; i++) {
      if (Math.abs(a - fracs[i][0] / fracs[i][1]) < 0.02) return fracs[i][2];
    }
    return (Math.round(a * 100) / 100).toString();
  }
  function pluralizeName(name) {
    if (/\bleaf$/.test(name)) return name.replace(/leaf$/, 'leaves');
    if (name === 'potato' || name === 'tomato') return name + 'es';
    if (/[^aeiou]y$/.test(name)) return name.slice(0, -1) + 'ies';
    if (/(s|x|ch|sh)$/.test(name)) return name + 'es';
    return name + 's';
  }
  function fmtItem(it) {
    var amt = it.hasAmount ? fmtAmount(it.amount) : '';
    if (amt) {
      var unit = it.unit;
      if (it.amount > 1 && UNIT_PLURAL[unit]) unit = UNIT_PLURAL[unit];
      var name = it.name;
      if (!unit && it.amount > 1) name = pluralizeName(name);
      return (amt + (unit ? ' ' + unit : '') + ' ' + name).trim();
    }
    return it.name + (it.count > 1 ? '  ×' + it.count : '');
  }
  function itemKey(it) { return it.name + '|' + it.unit; }

  // ---------- plan state ----------
  function emptyPlan() {
    var days = {};
    DAYS.forEach(function (d) { days[d] = []; });
    return { version: 1, days: days, checked: {}, moved: {}, updated: new Date().toISOString() };
  }
  function getPlan() {
    var plan = loadJson(PLAN_KEY, null);
    if (plan && plan.days) return plan;
    // First load only: import My Kitchen's older one-recipe-per-day plan.
    var old = loadJson(OLD_PLAN_KEY, null);
    plan = emptyPlan();
    if (old && typeof old === 'object') {
      DAYS.forEach(function (d) {
        if (typeof old[d] === 'string' && old[d]) plan.days[d] = [old[d]];
      });
    }
    return plan;
  }
  function savePlan(plan) {
    plan.updated = new Date().toISOString();
    saveJson(PLAN_KEY, plan);
    scheduleCloudSave();
  }

  // ---------- recipe data ----------
  var RECIPES = null;      // full records, by id
  var TITLE_INDEX = [];    // [{id, title}] for search
  var PAIRINGS = null;     // compact pairing index, fetched lazily
  var pairingsPromise = null;

  function loadRecipes() {
    var chain = Promise.reject();
    DATA_URLS.forEach(function (url) {
      chain = chain.catch(function () {
        return fetch(url).then(function (res) {
          if (!res.ok) throw new Error('HTTP ' + res.status);
          return res.json();
        });
      });
    });
    return chain.then(function (data) {
      RECIPES = {};
      TITLE_INDEX = [];
      (Array.isArray(data) ? data : []).forEach(function (r) {
        if (!r || !r.id) return;
        RECIPES[r.id] = r;
        TITLE_INDEX.push({ id: r.id, title: r.title || r.id });
      });
      return TITLE_INDEX.length;
    });
  }
  function loadPairings() {
    if (PAIRINGS) return Promise.resolve(PAIRINGS);
    if (pairingsPromise) return pairingsPromise;
    var chain = Promise.reject();
    PAIRING_URLS.forEach(function (url) {
      chain = chain.catch(function () {
        return fetch(url).then(function (res) {
          if (!res.ok) throw new Error('HTTP ' + res.status);
          return res.json();
        });
      });
    });
    pairingsPromise = chain.then(function (data) {
      PAIRINGS = data; return data;
    }, function () { PAIRINGS = null; return null; });
    return pairingsPromise;
  }
  function recipeIngredients(rec) {
    if (!rec) return [];
    var raw = rec.ingredients;
    if (typeof raw === 'string') {
      try { raw = JSON.parse(raw); } catch (e) { return []; }
    }
    return Array.isArray(raw) ? raw : [];
  }
  function detailUrl(id) {
    var r = RECIPES && RECIPES[id];
    var slug = r && r.slug ? r.slug : id;
    return 'recipes/' + encodeURIComponent(slug) + '.html';
  }

  // ---------- shopping list ----------
  function buildList(plan) {
    var recipes = [];
    DAYS.forEach(function (d) {
      (plan.days[d] || []).forEach(function (id) {
        if (RECIPES[id]) recipes.push(RECIPES[id]);
      });
    });
    var groups = {}, order = [];
    recipes.forEach(function (rec) {
      recipeIngredients(rec).forEach(function (ing) {
        var p = parseLine(ing);
        if (!p) return;
        var key = p.name + '|' + p.unit;
        var g = groups[key];
        if (!g) {
          g = { name: p.name, unit: p.unit, amount: null, hasAmount: false, count: 0, from: [] };
          groups[key] = g; order.push(key);
        }
        g.from.push(rec.title || rec.id);
        if (p.amount != null) {
          g.amount = (g.amount || 0) + p.amount; g.hasAmount = true;
        } else g.count += 1;
      });
    });
    var tobuy = [], pantry = [];
    order.forEach(function (key) {
      var g = groups[key];
      var override = plan.moved[key];
      var section = override || (isPantry(g.name) ? 'pantry' : 'tobuy');
      g.key = key;
      g.section = section;
      (section === 'pantry' ? pantry : tobuy).push(g);
    });
    return { recipes: recipes, tobuy: tobuy, pantry: pantry };
  }

  // Pairing slots: 2 hot + 2 cold, 2 non-alcoholic + 2 alcoholic.
  // Pass 1 takes at most one drink per recipe so the picks spread
  // across the week; pass 2 fills any slot still empty from anywhere.
  // A slot that cannot be filled is left out, never invented.
  var PAIR_SLOTS = [['cold', false], ['cold', true], ['warm', false], ['warm', true]];
  function findDrink(recipeId, slot, used) {
    if (!PAIRINGS || !PAIRINGS.byRecipe || !PAIRINGS.byRecipe[recipeId]) return null;
    var drinks = PAIRINGS.drinks || [];
    var ids = PAIRINGS.byRecipe[recipeId];
    for (var i = 0; i < ids.length; i++) {
      var d = drinks[ids[i]];
      if (!d) continue;
      if (d.t === slot[0] && !!d.a === slot[1] && used.indexOf(d.n) === -1) return d;
    }
    return null;
  }
  function pickPairings(recipes) {
    var picked = {}, used = [], contributed = {};
    var pass, s, r, d;
    for (pass = 0; pass < 2; pass++) {
      for (s = 0; s < PAIR_SLOTS.length; s++) {
        var slot = PAIR_SLOTS[s];
        var key = slot[0] + '|' + (slot[1] ? 'alc' : 'non');
        if (picked[key]) continue;
        for (r = 0; r < recipes.length; r++) {
          var rec = recipes[r];
          if (pass === 0 && contributed[rec.id]) continue;
          d = findDrink(rec.id, slot, used);
          if (d) {
            picked[key] = { drink: d.n, temp: d.t, alcoholic: d.a,
              vendor: d.v || 'none', fromRecipe: rec.title || rec.id };
            used.push(d.n); contributed[rec.id] = true;
            break;
          }
        }
      }
    }
    return picked;
  }

  // ---------- Supabase sync (meal_plans) ----------
  var client = null, userPromise = null, cloudTimer = null, syncNote = '';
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
  function syncFromCloud(plan) {
    return getUser().then(function (user) {
      if (!user) return plan;
      var c = getClient();
      return c.from('meal_plans').select('day,recipe_id').eq('user_id', user.id)
        .then(function (res) {
          if (res.error) {
            syncNote = 'Account sync unavailable (' + (res.error.message || 'meal_plans grant missing') +
              ') — this plan is saved in this browser only.';
            return plan;
          }
          var cloudDays = {};
          DAYS.forEach(function (d) { cloudDays[d] = []; });
          (res.data || []).forEach(function (row) {
            if (cloudDays[row.day] && row.recipe_id && cloudDays[row.day].indexOf(row.recipe_id) === -1) {
              cloudDays[row.day].push(row.recipe_id);
            }
          });
          var merged = emptyPlan();
          DAYS.forEach(function (d) {
            var seen = {};
            (plan.days[d] || []).concat(cloudDays[d]).forEach(function (id) {
              if (id && !seen[id]) { seen[id] = true; merged.days[d].push(id); }
            });
          });
          merged.checked = plan.checked; merged.moved = plan.moved;
          saveJson(PLAN_KEY, merged);
          var toPush = [];
          DAYS.forEach(function (d) {
            merged.days[d].forEach(function (id) {
              if (cloudDays[d].indexOf(id) === -1) toPush.push({ user_id: user.id, day: d, recipe_id: id });
            });
          });
          if (toPush.length) {
            c.from('meal_plans').insert(toPush).then(function () {}, function () {});
          }
          syncNote = 'Synced to your account.';
          return merged;
        }, function () { return plan; });
    });
  }
  function scheduleCloudSave() {
    if (cloudTimer) clearTimeout(cloudTimer);
    cloudTimer = setTimeout(function () {
      var plan = getPlan();
      getUser().then(function (user) {
        if (!user) return;
        var c = getClient();
        var rows = [];
        DAYS.forEach(function (d) {
          (plan.days[d] || []).forEach(function (id) {
            rows.push({ user_id: user.id, day: d, recipe_id: id });
          });
        });
        c.from('meal_plans').delete().eq('user_id', user.id).then(function (delRes) {
          if (delRes.error) {
            syncNote = 'Account sync unavailable — this plan is saved in this browser only.';
            renderSyncNote(); return;
          }
          if (!rows.length) { syncNote = 'Synced to your account.'; renderSyncNote(); return; }
          c.from('meal_plans').insert(rows).then(function (insRes) {
            syncNote = insRes.error
              ? 'Account sync unavailable — this plan is saved in this browser only.'
              : 'Synced to your account.';
            renderSyncNote();
          }, function () { syncNote = 'Account sync unavailable — this plan is saved in this browser only.'; renderSyncNote(); });
        }, function () { syncNote = 'Account sync unavailable — this plan is saved in this browser only.'; renderSyncNote(); });
      });
    }, 1000);
  }
  function renderSyncNote() {
    var el = $('sync-note');
    if (el) el.textContent = syncNote || 'Saved in this browser.';
  }

  // ---------- rendering ----------
  var plan = emptyPlan();
  var currentList = null;
  var currentPairings = null;
  var pairingsLoaded = false;

  function renderWeek() {
    var grid = $('week-grid');
    if (!grid) return;
    grid.innerHTML = DAYS.map(function (day) {
      var ids = plan.days[day] || [];
      var meals = ids.map(function (id) {
        var rec = RECIPES[id];
        var title = rec ? (rec.title || id) : id;
        return '<li><a href="' + escapeHtml(detailUrl(id)) + '">' + escapeHtml(title) + '</a>' +
          ' <button type="button" class="mini-x" data-remove-day="' + day + '" data-remove-id="' +
          escapeHtml(id) + '" aria-label="Remove ' + escapeHtml(title) + '">×</button></li>';
      }).join('');
      return '<div class="planner-day-card" data-day="' + day + '">' +
        '<div class="day-name">' + DAY_NAMES[day] + '</div>' +
        (meals ? '<ul class="day-meals">' + meals + '</ul>'
               : '<div class="day-empty">Nothing planned yet</div>') +
        '</div>';
    }).join('');
    grid.querySelectorAll('[data-remove-id]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var day = btn.getAttribute('data-remove-day');
        var id = btn.getAttribute('data-remove-id');
        plan.days[day] = (plan.days[day] || []).filter(function (x) { return x !== id; });
        savePlan(plan); renderWeek(); renderList();
      });
    });
    var count = DAYS.reduce(function (n, d) { return n + (plan.days[d] || []).length; }, 0);
    var summary = $('week-summary');
    if (summary) summary.textContent = count === 0
      ? 'Your week is empty — search below to add a recipe.'
      : count + (count === 1 ? ' recipe' : ' recipes') + ' planned this week.';
  }

  function renderSearch() {
    var input = $('plan-search');
    var box = $('plan-search-results');
    if (!input || !box) return;
    var q = input.value.trim().toLowerCase();
    if (!q) { box.innerHTML = ''; return; }
    var matches = TITLE_INDEX.filter(function (r) {
      return r.title.toLowerCase().indexOf(q) !== -1;
    }).slice(0, 20);
    if (!matches.length) {
      box.innerHTML = '<p class="save-note">No recipes match "' + escapeHtml(q) + '". Try a shorter word.</p>';
      return;
    }
    var day = ($('plan-day') && $('plan-day').value) || 'mon';
    box.innerHTML = matches.map(function (r) {
      var inWeek = DAYS.some(function (d) { return (plan.days[d] || []).indexOf(r.id) !== -1; });
      return '<div class="mini-result"><a href="' + escapeHtml(detailUrl(r.id)) + '">' +
        escapeHtml(r.title) + '</a>' +
        '<button type="button" class="btn' + (inWeek ? '' : ' primary') + '" data-add-id="' +
        escapeHtml(r.id) + '"' + (inWeek ? ' disabled' : '') + '>' +
        (inWeek ? 'In your week ✓' : 'Add to ' + DAY_NAMES[day]) + '</button></div>';
    }).join('');
    box.querySelectorAll('[data-add-id]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.getAttribute('data-add-id');
        var d = ($('plan-day') && $('plan-day').value) || 'mon';
        if ((plan.days[d] || []).indexOf(id) === -1) plan.days[d].push(id);
        savePlan(plan); renderWeek(); renderSearch(); renderList();
      });
    });
  }

  function listItemHtml(it, section) {
    var key = itemKey(it);
    var checked = !!plan.checked[key];
    var other = section === 'pantry' ? 'tobuy' : 'pantry';
    var otherLabel = section === 'pantry' ? 'To Buy' : 'Pantry';
    return '<li class="shop-item' + (checked ? ' checked' : '') + '" data-key="' + escapeHtml(key) + '">' +
      '<label><input type="checkbox" data-check-key="' + escapeHtml(key) + '"' +
      (checked ? ' checked' : '') + '><span class="shop-box" aria-hidden="true"></span>' +
      '<span class="shop-label">' + escapeHtml(fmtItem(it)) + '</span></label>' +
      '<span class="shop-from" title="Used in: ' + escapeHtml(it.from.join(', ')) + '">' +
      escapeHtml(it.from.length > 1 ? it.from.length + ' recipes' : it.from[0] || '') + '</span>' +
      '<button type="button" class="mini-move" data-move-key="' + escapeHtml(key) +
      '" data-move-to="' + other + '" title="Move to ' + otherLabel + '">→ ' + otherLabel + '</button>' +
      '</li>';
  }
  function pairingItemHtml(slotKey, p) {
    var key = 'pair|' + p.drink;
    var checked = !!plan.checked[key];
    var kind = (p.temp === 'warm' ? 'Hot' : 'Cold') + ' · ' + (p.alcoholic ? 'Alcoholic' : 'Non-alcoholic');
    var buy = p.vendor && p.vendor !== 'none'
      ? ' · Buy: ' + escapeHtml(p.vendor) + ' (TODO-affiliate)'
      : '';
    return '<li class="shop-item' + (checked ? ' checked' : '') + '" data-key="' + escapeHtml(key) + '">' +
      '<label><input type="checkbox" data-check-key="' + escapeHtml(key) + '"' +
      (checked ? ' checked' : '') + '><span class="shop-box" aria-hidden="true"></span>' +
      '<span class="shop-label">' + escapeHtml(p.drink) + '</span></label>' +
      '<span class="shop-from">' + escapeHtml(kind) + ' · pairs with ' + escapeHtml(p.fromRecipe) + buy + '</span>' +
      '</li>';
  }
  function renderList() {
    var section = $('shopping-section');
    if (!section || !RECIPES) return;
    currentList = buildList(plan);
    var totalRecipes = currentList.recipes.length;
    $('shop-count').textContent = totalRecipes === 0
      ? 'Add recipes to your week, then generate the list.'
      : 'From ' + totalRecipes + (totalRecipes === 1 ? ' recipe' : ' recipes') + ' this week.';
    var tobuyHtml = currentList.tobuy.map(function (it) { return listItemHtml(it, 'tobuy'); }).join('');
    var pantryHtml = currentList.pantry.map(function (it) { return listItemHtml(it, 'pantry'); }).join('');
    $('tobuy-list').innerHTML = tobuyHtml || '<li class="empty-note">Nothing to buy — everything is pantry.</li>';
    $('pantry-list').innerHTML = pantryHtml || '<li class="empty-note">No pantry items in this week.</li>';
    $('tobuy-count').textContent = currentList.tobuy.length + ' items';
    $('pantry-count').textContent = currentList.pantry.length + ' items';
    renderPairings();
    bindListEvents();
    renderPrintView();
  }
  function renderPairings() {
    var box = $('pairing-list');
    var note = $('pairing-note');
    if (!box) return;
    if (!pairingsLoaded) {
      box.innerHTML = '<li class="empty-note">Loading pairings…</li>';
      loadPairings().then(function () {
        pairingsLoaded = true; renderPairings(); renderPrintView();
      });
      return;
    }
    if (!PAIRINGS) {
      box.innerHTML = '<li class="empty-note">Pairings are unavailable right now — the pairing index could not be loaded.</li>';
      if (note) note.textContent = '';
      currentPairings = {};
      return;
    }
    currentPairings = pickPairings(currentList.recipes);
    var order = ['cold|non', 'cold|alc', 'warm|non', 'warm|alc'];
    var labels = { 'cold|non': 'Cold · Non-alcoholic', 'cold|alc': 'Cold · Alcoholic',
      'warm|non': 'Hot · Non-alcoholic', 'warm|alc': 'Hot · Alcoholic' };
    var filled = order.filter(function (k) { return currentPairings[k]; });
    box.innerHTML = filled.length
      ? filled.map(function (k) { return pairingItemHtml(k, currentPairings[k]); }).join('')
      : '<li class="empty-note">No pairings for this week — none of the planned recipes have pairing data.</li>';
    if (note) {
      note.textContent = filled.length === 4
        ? 'All 4 pairing slots filled from this week’s recipes.'
        : 'Only ' + filled.length + ' of 4 pairing slots could be filled from this week’s recipes' +
          (filled.length ? ' (missing: ' + order.filter(function (k) { return !currentPairings[k]; })
            .map(function (k) { return labels[k]; }).join(', ') + ').' : '.');
    }
    bindListEvents();
  }
  function bindListEvents() {
    document.querySelectorAll('[data-check-key]:not([data-bound])').forEach(function (cb) {
      cb.setAttribute('data-bound', '1');
      cb.addEventListener('change', function () {
        var key = cb.getAttribute('data-check-key');
        if (cb.checked) plan.checked[key] = true; else delete plan.checked[key];
        savePlan(plan);
        var li = cb.closest('li.shop-item');
        if (li) li.classList.toggle('checked', cb.checked);
        renderPrintView();
      });
    });
    document.querySelectorAll('[data-move-key]:not([data-bound])').forEach(function (btn) {
      btn.setAttribute('data-bound', '1');
      btn.addEventListener('click', function () {
        var key = btn.getAttribute('data-move-key');
        plan.moved[key] = btn.getAttribute('data-move-to');
        savePlan(plan); renderList();
      });
    });
  }
  // The print view is built from the same grouped items as the screen
  // list — one source of truth. Checkboxes print as empty squares.
  function renderPrintView() {
    var pv = $('print-view');
    if (!pv || !currentList) return;
    function lines(items) {
      return items.map(function (it) { return '☐  ' + fmtItem(it); }).join('\n');
    }
    var pairingLines = [];
    if (currentPairings) {
      ['cold|non', 'cold|alc', 'warm|non', 'warm|alc'].forEach(function (k) {
        var p = currentPairings[k];
        if (p) pairingLines.push('☐  ' + p.drink + '  (' +
          (p.temp === 'warm' ? 'Hot' : 'Cold') + ' · ' +
          (p.alcoholic ? 'Alcoholic' : 'Non-alcoholic') + ')');
      });
    }
    var weekLines = DAYS.map(function (d) {
      var ids = plan.days[d] || [];
      if (!ids.length) return null;
      var titles = ids.map(function (id) { var r = RECIPES[id]; return r ? (r.title || id) : id; });
      return DAY_NAMES[d] + ': ' + titles.join(' + ');
    }).filter(Boolean).join('\n');
    pv.innerHTML =
      '<h1>Weekly Shopping List — JustTheRecipe</h1>' +
      '<p>' + escapeHtml(new Date().toLocaleDateString()) + '</p>' +
      (weekLines ? '<h2>This week</h2><pre>' + escapeHtml(weekLines) + '</pre>' : '') +
      '<h2>To Buy (' + currentList.tobuy.length + ')</h2><pre>' +
      escapeHtml(lines(currentList.tobuy) || '—') + '</pre>' +
      '<h2>Pantry (' + currentList.pantry.length + ')</h2><pre>' +
      escapeHtml(lines(currentList.pantry) || '—') + '</pre>' +
      '<h2>Pairings (' + pairingLines.length + ')</h2><pre>' +
      escapeHtml(pairingLines.join('\n') || '—') + '</pre>';
  }

  // ---------- wire-up ----------
  function init() {
    plan = getPlan();
    try {
      var c0 = getClient();
      if (c0) c0.auth.onAuthStateChange(function () { userPromise = null; });
    } catch (e) {}
    var status = $('data-status');
    loadRecipes().then(function (n) {
      if (status) status.textContent = n.toLocaleString() + ' recipes loaded.';
      syncFromCloud(plan).then(function (merged) {
        plan = merged; renderWeek(); renderList(); renderSyncNote();
      });
      renderWeek(); renderList(); renderSyncNote();
    }, function () {
      if (status) status.textContent = 'Could not load recipes.json — search is unavailable, but a saved week still shows.';
      renderWeek(); renderSyncNote();
    });
    var search = $('plan-search');
    if (search) search.addEventListener('input', renderSearch);
    var daySel = $('plan-day');
    if (daySel) daySel.addEventListener('change', renderSearch);
    var sample = $('load-sample');
    if (sample) sample.addEventListener('click', function () {
      DAYS.forEach(function (d) { plan.days[d] = (SAMPLE_WEEK[d] || []).slice(); });
      savePlan(plan); renderWeek(); renderList();
    });
    var clear = $('clear-week');
    if (clear) clear.addEventListener('click', function () {
      plan = emptyPlan(); savePlan(plan); renderWeek(); renderList();
    });
    var genBtn = $('generate-list');
    if (genBtn) genBtn.addEventListener('click', function () {
      renderList();
      var sec = $('shopping-section');
      if (sec) sec.scrollIntoView({ behavior: 'smooth' });
    });
    var printBtn = $('print-list');
    if (printBtn) printBtn.addEventListener('click', function () {
      renderPrintView(); window.print();
    });
  }

  document.addEventListener('DOMContentLoaded', init);
})();
