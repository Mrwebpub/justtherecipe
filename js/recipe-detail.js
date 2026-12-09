// JustTheRecipe — detail page behavior (v4)
// ---------------------------------------------------------------
// Shared by every /recipes/*.html page. Vanilla JS, no build step.
// Needs window.JTR_RECIPE (set by an inline <script> on the page
// before this file loads) and, for reviews/notes, the Supabase
// client (CDN) + js/supabase-config.js. If Supabase is missing or
// the config is still placeholder, reviews/notes degrade gracefully
// and everything else (favorites, servings, copy, print) still works.
(function () {
  'use strict';

  var RECIPE = window.JTR_RECIPE || {};
  var SLUG = RECIPE.slug || '';
  var RECIPE_ID = RECIPE.id || '';

  function $(id) { return document.getElementById(id); }

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  // Format a quantity the way a cook reads it: 1, 1.5 -> 1 1/2.
  var FRACS = [[0.125, '⅛'], [0.25, '¼'], [0.33, '⅓'], [0.375, '⅜'],
               [0.5, '½'], [0.625, '⅝'], [0.67, '⅔'], [0.75, '¾'], [0.875, '⅞']];
  function fmtQty(q) {
    if (q == null || isNaN(q)) return '';
    var whole = Math.floor(q);
    var frac = q - whole;
    var out = '';
    if (whole > 0) out = String(whole);
    if (frac > 0.02) {
      var best = null, bestDiff = 1;
      for (var i = 0; i < FRACS.length; i++) {
        var diff = Math.abs(frac - FRACS[i][0]);
        if (diff < bestDiff) { bestDiff = diff; best = FRACS[i][1]; }
      }
      if (best && bestDiff <= 0.03) {
        out += best;
      } else {
        var dec = (Math.round(frac * 100) / 100).toString().replace(/^0/, '');
        out += (whole > 0 ? ' ' : '') + dec;
      }
    }
    return out || '0';
  }

  // ---------- Supabase ----------
  var supabaseClient = null;
  var currentUser = null;
  try {
    if (window.supabase && window.SUPABASE_URL && window.SUPABASE_URL.indexOf('https://') === 0
        && window.SUPABASE_ANON_KEY && window.SUPABASE_ANON_KEY.length > 20) {
      supabaseClient = window.supabase.createClient(window.SUPABASE_URL, window.SUPABASE_ANON_KEY);
    }
  } catch (e) { supabaseClient = null; }

  function updateHeader(session) {
    var btn = $('profile-btn');
    if (!btn) return;
    btn.textContent = (session && session.user) ? '👤 My account' : '👤 Log in';
  }

  // ---------- Recently Viewed (localStorage, shown on the homepage) ----------
  var RECENT_KEY = 'jtr_recent';
  function recordRecentView() {
    if (!SLUG || !RECIPE.title) return;
    var list = [];
    try { var v = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]'); if (Array.isArray(v)) list = v; }
    catch (e) { list = []; }
    list = list.filter(function (r) { return r && r.slug !== SLUG; });
    list.unshift({ slug: SLUG, title: RECIPE.title });
    try { localStorage.setItem(RECENT_KEY, JSON.stringify(list.slice(0, 4))); } catch (e) {}
  }

  // ---------- Favorites (localStorage cache + account sync, shared with My Kitchen) ----------
  // window.JTRFavorites (js/favorites-sync.js) owns the Supabase side;
  // when it is absent (old cached copy of this file) everything below
  // still works local-only, exactly as before.
  var FAV_KEY = 'jtr_favorites';
  function getFavs() {
    if (window.JTRFavorites) return window.JTRFavorites.getLocal();
    try { var v = JSON.parse(localStorage.getItem(FAV_KEY) || '[]'); return Array.isArray(v) ? v : []; }
    catch (e) { return []; }
  }
  function setFavs(favs) {
    if (window.JTRFavorites) { window.JTRFavorites.setLocal(favs); return; }
    try { localStorage.setItem(FAV_KEY, JSON.stringify(favs)); } catch (e) { /* private mode */ }
  }
  function renderFavPill() {
    var pill = $('fav-pill');
    if (!pill || !RECIPE_ID) return;
    var fav = getFavs().indexOf(RECIPE_ID) !== -1;
    pill.textContent = fav ? '❤️ Favorited' : '🤍 Favorite';
    pill.classList.toggle('is-fav', fav);
  }
  function initFavorites() {
    var pill = $('fav-pill');
    if (!pill || !RECIPE_ID) return;
    renderFavPill();
    pill.addEventListener('click', function () {
      var favs = getFavs();
      var i = favs.indexOf(RECIPE_ID);
      var adding = i === -1;
      if (adding) favs.push(RECIPE_ID); else favs.splice(i, 1);
      setFavs(favs);
      renderFavPill();
      // Signed in: mirror the change to the account. A failed write is
      // retried by the next sync (adds) or the next toggle (removes);
      // the pill never blocks on the network.
      if (window.JTRFavorites) {
        if (adding) window.JTRFavorites.addToCloud(RECIPE_ID);
        else window.JTRFavorites.removeFromCloud(RECIPE_ID);
      }
    });
  }

  // ---------- Add to week (Weekly Meal Planner) ----------
  // Local-only write to `jtr_week_plan` (same shape planner.js uses).
  // Adds to the first empty day (Mon-Sun); if every day has a recipe,
  // adds to Monday as an extra. Clicking again removes it. The planner
  // page picks the change up on its next visit and syncs it to the
  // account when signed in.
  var PLAN_KEY = 'jtr_week_plan';
  var PLAN_DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
  var PLAN_DAY_NAMES = { mon: 'Mon', tue: 'Tue', wed: 'Wed', thu: 'Thu', fri: 'Fri', sat: 'Sat', sun: 'Sun' };
  function getPlan() {
    try {
      var v = JSON.parse(localStorage.getItem(PLAN_KEY) || 'null');
      if (v && v.days) return v;
    } catch (e) { /* fall through */ }
    var days = {};
    PLAN_DAYS.forEach(function (d) { days[d] = []; });
    return { version: 1, days: days, checked: {}, moved: {} };
  }
  function setPlan(plan) {
    try { localStorage.setItem(PLAN_KEY, JSON.stringify(plan)); } catch (e) { /* private mode */ }
  }
  function planDayOf(id) {
    var plan = getPlan();
    for (var i = 0; i < PLAN_DAYS.length; i++) {
      if ((plan.days[PLAN_DAYS[i]] || []).indexOf(id) !== -1) return PLAN_DAYS[i];
    }
    return null;
  }
  function renderPlanPill() {
    var pill = $('plan-pill');
    if (!pill || !RECIPE_ID) return;
    var day = planDayOf(RECIPE_ID);
    pill.textContent = day ? '✓ Planned for ' + PLAN_DAY_NAMES[day] : '📅 Add to week';
    pill.classList.toggle('is-planned', !!day);
  }
  function initPlanPill() {
    var pill = $('plan-pill');
    if (!pill || !RECIPE_ID) return;
    renderPlanPill();
    pill.addEventListener('click', function () {
      var plan = getPlan();
      var day = planDayOf(RECIPE_ID);
      if (day) {
        plan.days[day] = (plan.days[day] || []).filter(function (x) { return x !== RECIPE_ID; });
      } else {
        var target = null;
        for (var i = 0; i < PLAN_DAYS.length; i++) {
          if (!(plan.days[PLAN_DAYS[i]] || []).length) { target = PLAN_DAYS[i]; break; }
        }
        if (!target) target = 'mon';
        if (!plan.days[target]) plan.days[target] = [];
        plan.days[target].push(RECIPE_ID);
      }
      setPlan(plan);
      renderPlanPill();
    });
  }

  // ---------- Servings scaler ----------
  function initScaler() {
    var sel = $('serving-scale');
    var countEl = $('serving-count');
    var costEl = $('cost-pill');
    if (!sel || !countEl) return;
    var baseServings = parseInt(sel.getAttribute('data-base-servings') || '1', 10) || 1;
    var costPer = parseFloat(sel.getAttribute('data-cost-per-serving') || '0') || 0;
    function apply(factor) {
      var items = document.querySelectorAll('#ingredient-list li[data-qty]');
      for (var i = 0; i < items.length; i++) {
        var li = items[i];
        var q = parseFloat(li.getAttribute('data-qty'));
        var unit = li.getAttribute('data-unit') || '';
        if (!isNaN(q)) li.textContent = fmtQty(q * factor) + ' ' + unit;
      }
      countEl.textContent = String(baseServings * factor);
      if (costEl && costPer > 0) {
        var total = costPer * baseServings * factor;
        costEl.textContent = 'Est. $' + costPer.toFixed(2) + '/serving ($' + total.toFixed(2) + '/recipe)';
      }
    }
    sel.addEventListener('change', function () { apply(parseInt(sel.value, 10) || 1); });
  }

  // ---------- Copy list / copy link / print / cook mode ----------
  function ingredientText() {
    var lines = [];
    var items = document.querySelectorAll('#ingredient-list li');
    for (var i = 0; i < items.length; i++) lines.push(items[i].textContent.trim());
    return lines.join('\n');
  }
  function copyText(text, done) {
    function fallback() {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); } catch (e) { /* clipboard unavailable */ }
      document.body.removeChild(ta);
      if (done) done();
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { if (done) done(); }, fallback);
    } else fallback();
  }
  function initActions() {
    var copyList = $('copy-list-btn');
    if (copyList) copyList.addEventListener('click', function () {
      copyText(ingredientText(), function () {
        copyList.textContent = '✓ Copied!';
        setTimeout(function () { copyList.textContent = '📋 Copy List'; }, 2000);
      });
    });
    var copyLink = $('copy-link-btn');
    if (copyLink) copyLink.addEventListener('click', function () {
      copyText(window.location.href, function () {
        copyLink.textContent = '✓ Copied!';
        setTimeout(function () { copyLink.textContent = '🔗 Copy Link'; }, 2000);
      });
    });
    var printBtn = $('print-btn');
    if (printBtn) printBtn.addEventListener('click', function () { window.print(); });
    var cookBtn = $('cook-mode-btn');
    var wakeLock = null;
    function requestWakeLock() {
      if (!navigator.wakeLock || !navigator.wakeLock.request) return;
      navigator.wakeLock.request('screen').then(function (s) {
        wakeLock = s;
        s.addEventListener('release', function () { if (wakeLock === s) wakeLock = null; });
      }).catch(function () {});
    }
    if (cookBtn) cookBtn.addEventListener('click', function () {
      var on = document.body.classList.toggle('cook-mode');
      cookBtn.classList.toggle('active', on);
      cookBtn.textContent = on ? '☀️ Cooking…' : '☀️ Cook Mode';
      if (on) {
        requestWakeLock();
      } else if (wakeLock) {
        try { wakeLock.release(); } catch (e) {}
        wakeLock = null;
      }
    });
    // The lock drops when the tab is hidden; re-acquire when coming back.
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden && document.body.classList.contains('cook-mode') && !wakeLock) {
        requestWakeLock();
      }
    });
    var steps = document.querySelectorAll('#step-list li');
    for (var i = 0; i < steps.length; i++) {
      steps[i].addEventListener('click', function () {
        if (document.body.classList.contains('cook-mode')) this.classList.toggle('step-done');
      });
    }
    var insta = $('instacart-btn');
    if (insta) insta.addEventListener('click', function () {
      // No one-click cart API on a static page: copy the shopping list
      // and open Instacart, where the list can be pasted/searched.
      window.open('https://www.instacart.com/', '_blank');
      copyText(ingredientText());
      insta.textContent = '✓ List copied — paste it in Instacart';
      setTimeout(function () {
        insta.innerHTML = 'One-Click to Instacart, from: Albertsons, Aldi, BJ&rsquo;s, Costco, Giant Eagle, Kroger, Publix, Safeway, Sam&rsquo;s Club, Sprouts, Target, Walmart &amp; more &rarr;';
      }, 4000);
    });
  }

  // ---------- Cooking notes ----------
  var NOTE_KEY = 'jtr_note_' + SLUG;
  function noteStatus(msg) { var el = $('notes-status'); if (el) el.textContent = msg; }
  // Shows/hides the note Delete button; assigned by initNotes once the
  // button exists. No-op until then so loadNote can call it safely.
  var refreshDeleteBtn = function () {};
  function setNotesLabel(synced) {
    var el = $('notes-sync-label');
    if (el) el.textContent = synced ? '(SYNCED)' : '(LOG IN TO SYNC)';
  }
  function loadNote() {
    var ta = $('note-text');
    if (!ta || !SLUG) return;
    var local = null;
    try { local = localStorage.getItem(NOTE_KEY); } catch (e) {}
    if (!supabaseClient || !currentUser) {
      if (local) ta.value = local;
      setNotesLabel(false);
      refreshDeleteBtn();
      return;
    }
    supabaseClient.from('cooking_notes').select('body').eq('user_id', currentUser.id).eq('recipe_slug', SLUG).maybeSingle()
      .then(function (res) {
        if (res.data && res.data.body != null) {
          ta.value = res.data.body;
          setNotesLabel(true);
        } else if (local) {
          // A note saved on this device before signing in: push it up.
          ta.value = local;
          saveNoteToCloud(local, true);
        } else {
          setNotesLabel(true);
        }
        refreshDeleteBtn();
      }, function () { if (local) ta.value = local; setNotesLabel(false); refreshDeleteBtn(); });
  }
  function saveNoteToCloud(body, silent) {
    if (!supabaseClient || !currentUser) return;
    supabaseClient.from('cooking_notes').upsert({
      user_id: currentUser.id, recipe_slug: SLUG, body: body,
      updated_at: new Date().toISOString()
    }, { onConflict: 'user_id,recipe_slug' }).then(function (res) {
      if (!res.error) {
        try { localStorage.removeItem(NOTE_KEY); } catch (e) {}
        setNotesLabel(true);
        if (!silent) noteStatus('Saved & synced ✓');
      } else if (!silent) noteStatus('Couldn’t sync — saved on this device.');
    });
  }
  function initNotes() {
    var btn = $('save-note-btn');
    var ta = $('note-text');
    if (!btn || !ta || !SLUG) return;
    // Delete button: built here so the 7,225 pages need no change. If a
    // future rebuild puts one in the markup, reuse it instead of doubling up.
    var del = $('delete-note-btn');
    if (!del) {
      del = document.createElement('button');
      del.type = 'button';
      del.className = 'mini-btn';
      del.id = 'delete-note-btn';
      del.textContent = 'Delete';
      btn.parentNode.insertBefore(del, btn.nextSibling);
    }
    refreshDeleteBtn = function () {
      del.style.display = ta.value.trim() ? '' : 'none';
    };
    ta.addEventListener('input', refreshDeleteBtn);
    del.addEventListener('click', function () {
      ta.value = '';
      refreshDeleteBtn();
      if (supabaseClient && currentUser) {
        supabaseClient.from('cooking_notes').delete().eq('user_id', currentUser.id).eq('recipe_slug', SLUG)
          .then(function (res) {
            if (!res.error) {
              try { localStorage.removeItem(NOTE_KEY); } catch (e) {}
              noteStatus('Note deleted ✓');
            } else {
              // Fall back to the proven clear path: save an empty note.
              saveNoteToCloud('', true);
              noteStatus('Note deleted ✓');
            }
          }, function () {
            saveNoteToCloud('', true);
            noteStatus('Note deleted ✓');
          });
      } else {
        try { localStorage.removeItem(NOTE_KEY); } catch (e) {}
        noteStatus('Note deleted.');
      }
    });
    btn.addEventListener('click', function () {
      var body = ta.value;
      if (supabaseClient && currentUser) {
        saveNoteToCloud(body, false);
      } else {
        try { localStorage.setItem(NOTE_KEY, body); } catch (e) {}
        setNotesLabel(false);
        noteStatus('Saved on this device — log in to sync it.');
      }
      refreshDeleteBtn();
    });
  }

  // ---------- Reviews ----------
  var selectedStars = 0;
  var myReview = null;
  var myDisplayName = null;

  function starsHtml(avg) {
    var pct = Math.max(0, Math.min(100, (avg / 5) * 100));
    return '<span class="stars-outer">★★★★★<span class="stars-inner" style="width:' + pct + '%">★★★★★</span></span>';
  }
  function deriveName(email) {
    var local = String(email || '').split('@')[0];
    var parts = local.split(/[._\-]+/).filter(function (p) { return p; });
    if (!parts.length) return 'Cook';
    var first = parts[0].charAt(0).toUpperCase() + parts[0].slice(1);
    if (parts.length > 1) return first + ' ' + parts[1].charAt(0).toUpperCase() + '.';
    return first;
  }
  function getDisplayName() {
    if (myDisplayName) return Promise.resolve(myDisplayName);
    if (!supabaseClient || !currentUser) return Promise.resolve('Cook');
    return supabaseClient.from('profiles').select('display_name').eq('id', currentUser.id).maybeSingle()
      .then(function (res) {
        var name = res.data && res.data.display_name ? res.data.display_name : deriveName(currentUser.email);
        myDisplayName = name;
        return name;
      }, function () { return deriveName(currentUser.email); });
  }
  function renderReviews(rows) {
    var avgEl = $('reviews-avg');
    var listEl = $('review-list');
    if (!avgEl || !listEl) return;
    var count = rows.length;
    if (count > 0) {
      var sum = 0;
      for (var i = 0; i < rows.length; i++) sum += rows[i].stars || 0;
      var avg = sum / count;
      avgEl.innerHTML = starsHtml(avg) + ' ' + avg.toFixed(1) + ' ★ (' + count + ')';
    } else if (RECIPE.rating) {
      var rc = RECIPE.ratingCount ? ' (' + RECIPE.ratingCount + ')' : '';
      avgEl.innerHTML = starsHtml(RECIPE.rating) + ' ' + Number(RECIPE.rating).toFixed(1) + ' ★' + rc;
    } else {
      avgEl.textContent = 'No reviews yet — be the first!';
    }
    if (count === 0) {
      listEl.innerHTML = '<p class="no-reviews">No one has reviewed this recipe yet.</p>';
      return;
    }
    var html = '';
    for (var j = 0; j < rows.length; j++) {
      var r = rows[j];
      var date = '';
      try { date = new Date(r.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }); } catch (e) {}
      html += '<div class="review-item"><div class="review-meta"><strong>' + esc(r.display_name || 'Cook') + '</strong> · '
        + starsHtml(r.stars || 0)
        + (date ? ' · <span class="review-date">' + esc(date) + '</span>' : '')
        + ((currentUser && r.user_id === currentUser.id)
            ? ' <button type="button" class="review-delete" data-review-id="' + esc(r.id) + '">Delete</button>' : '')
        + '</div>';
      if (r.body) html += '<p class="review-body">' + esc(r.body) + '</p>';
      html += '</div>';
    }
    listEl.innerHTML = html;
    var dels = listEl.querySelectorAll('.review-delete');
    for (var k = 0; k < dels.length; k++) {
      dels[k].addEventListener('click', function () {
        var id = this.getAttribute('data-review-id');
        if (!supabaseClient || !currentUser || !id) return;
        supabaseClient.from('reviews').delete().eq('id', id).eq('user_id', currentUser.id)
          .then(function () { loadReviews(); });
      });
    }
  }
  function loadReviews() {
    var avgEl = $('reviews-avg');
    var listEl = $('review-list');
    if (!avgEl || !listEl || !SLUG) return;
    if (!supabaseClient) {
      if (RECIPE.rating) {
        var rc = RECIPE.ratingCount ? ' (' + RECIPE.ratingCount + ')' : '';
        avgEl.innerHTML = starsHtml(RECIPE.rating) + ' ' + Number(RECIPE.rating).toFixed(1) + ' ★' + rc;
      } else avgEl.textContent = 'No reviews yet — be the first!';
      listEl.innerHTML = '<p class="no-reviews">Sign-in is needed to load and post reviews.</p>';
      return;
    }
    supabaseClient.from('reviews').select('id,user_id,stars,body,display_name,created_at')
      .eq('recipe_slug', SLUG).order('created_at', { ascending: false }).limit(50)
      .then(function (res) {
        if (res.error) {
          listEl.innerHTML = '<p class="no-reviews">Couldn’t load reviews right now.</p>';
          return;
        }
        var rows = res.data || [];
        myReview = null;
        if (currentUser) {
          for (var i = 0; i < rows.length; i++) {
            if (rows[i].user_id === currentUser.id) { myReview = rows[i]; break; }
          }
        }
        renderReviews(rows);
        syncReviewForm();
      });
  }
  function syncReviewForm() {
    var form = $('review-form');
    var note = $('review-login-note');
    var postBtn = $('review-post-btn');
    var input = $('review-input');
    if (!form || !note) return;
    if (!currentUser) {
      form.style.display = 'none';
      note.style.display = 'block';
      return;
    }
    form.style.display = 'block';
    note.style.display = 'none';
    if (myReview) {
      selectedStars = myReview.stars || 0;
      if (input) input.value = myReview.body || '';
      if (postBtn) postBtn.textContent = 'Update review';
    } else {
      if (postBtn) postBtn.textContent = 'Post';
    }
    paintPicker();
  }
  function paintPicker() {
    var btns = document.querySelectorAll('#star-picker .star-btn');
    for (var i = 0; i < btns.length; i++) {
      var n = parseInt(btns[i].getAttribute('data-stars'), 10);
      btns[i].classList.toggle('picked', n <= selectedStars);
    }
  }
  function reviewStatus(msg) { var el = $('review-status'); if (el) el.textContent = msg; }
  function initReviews() {
    var picker = $('star-picker');
    if (picker) {
      var btns = picker.querySelectorAll('.star-btn');
      for (var i = 0; i < btns.length; i++) {
        btns[i].addEventListener('click', function () {
          selectedStars = parseInt(this.getAttribute('data-stars'), 10) || 0;
          paintPicker();
        });
      }
    }
    var postBtn = $('review-post-btn');
    if (postBtn) postBtn.addEventListener('click', function () {
      if (!supabaseClient || !currentUser) { reviewStatus('Log in to post a review.'); return; }
      if (!selectedStars) { reviewStatus('Pick a star rating first.'); return; }
      var body = ($('review-input') ? $('review-input').value : '').trim();
      reviewStatus('Posting…');
      getDisplayName().then(function (name) {
        return supabaseClient.from('reviews').upsert({
          user_id: currentUser.id, recipe_slug: SLUG, stars: selectedStars,
          body: body, display_name: name, updated_at: new Date().toISOString()
        }, { onConflict: 'user_id,recipe_slug' });
      }).then(function (res) {
        if (res.error) { reviewStatus('Couldn’t post — please try again.'); return; }
        reviewStatus('Thanks — your review is live.');
        loadReviews();
      });
    });
  }

  // ---------- Auth wiring + boot ----------
  function onSession(session) {
    currentUser = (session && session.user) || null;
    updateHeader(session);
    loadNote();
    loadReviews();
    syncReviewForm();
    // Favorites: merge the account set with this device's cache (union),
    // push any local-only ids up once, then re-render the pill.
    if (window.JTRFavorites) {
      window.JTRFavorites.syncFromCloud().then(function () { renderFavPill(); });
    }
  }
  function boot() {
    recordRecentView();
    initFavorites();
    initPlanPill();
    initScaler();
    initActions();
    initNotes();
    initReviews();
    loadReviews();
    loadNote();
    if (supabaseClient) {
      supabaseClient.auth.getSession().then(function (res) { onSession(res.data && res.data.session); });
      supabaseClient.auth.onAuthStateChange(function (_event, session) { onSession(session); });
    } else {
      updateHeader(null);
    }
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
