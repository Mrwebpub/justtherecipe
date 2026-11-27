# JustTheRecipe — Deployment & Architecture Handoff (For Claude Review)

**Tagline:** No life stories. No pop-ups. Free forever.
**Deployment Type:** Zero-build static HTML5/CSS3/Vanilla JS + Optional Python Photo Enricher

---

## 1. Instant Deployment Instructions
Because `index.html` is 100% self-contained with zero external CSS/JS build dependencies:
1. **Netlify Drop / Vercel / Cloudflare Pages / GitHub Pages:** Upload the root folder containing `index.html` and `assets/` — the site works immediately with zero compilation.
2. **Local Testing:** Open `index.html` directly in any modern browser, or run `python3 -m http.server 8080` and visit `http://localhost:8080`.

---

## 2. Included Files in This Bundle
- `index.html` — Complete live site with:
  - **Locked Inline Header:** Logo + `🍽️ Discover`, `🧊 Fridge Matcher`, `🍳 My Kitchen`, `➕ Submit Recipe`, and `👤 Log in` (`Alex`) on one non-scrolling row.
  - **What Are You Craving? Strip:** 18 mood/style pills with custom inline SVG icons.
  - **Filter By Inline Checkboxes (Option 3 Active + 4 Saved Modes):** Inline checkboxes (`Cuisine`, `Protein`, `Veggies`, `Diet`, `Method`, `Time`, `Search`) in small light-grey text right beside `Filter by:`, plus 4 saved stack modes (`Idea 3: Checkboxes`, `Default: All Rows`, `Idea 1: Chip Switcher`, `Idea 2: Single-Row Popovers`) switchable in Launch Preview Controls or Account Settings.
  - **Small Recipe Cards:**
    - Top-left photo pill: `❤️ Favorite` (shown **only** if already favorited).
    - Top-right photo pill: `★★★★★ 👑` (Recommended) or translucent white pill with `1.5px solid #111827` border showing `★ rating (count)`.
    - Bottom-left/right photo pills: `Region` & `Flag + Country`.
    - 2-Column metadata grid under title: Row 1 (`Method` | `Vibe`), Row 2 (`# ingredients · Serves #` | `$X.XX/srv`), Dotted line, Bottom row (`Diet` | `⏱️ Cook Time`).
  - **Large Recipe Detail Card:**
    - Top metadata row: `Region`, `Country`, and inline `🤍 Favorite / ❤️ Favorited` toggle pill on left; `Method` + `★★★★★ 👑` on right.
    - Profile-driven `US / Metric` setting: When set in User Profile (`US Customary` or `Metric`), recipes auto-convert and hide the unit toggle button on the card.
    - Ingredients header: `📋 Copy List` followed by `🔆 Cook Mode` (launches full-screen step-by-step Cook Mode overlay with clickable auto-detected countdown timers).
    - **1–3 Artisanal Pantry Affiliate Links** per recipe (dotted amber underline) + **Order Ingredients** (Instacart, Safeway, Walmart, Amazon Fresh) + **Equipment Used** (minimum **8 equipment items** per recipe inside a `#EFF6FF` light-blue card with `1px solid #1E3A8A` dark-blue border and `10px` rounded corners).
    - **Instructions**, **🧊 Storage & Reheat**, **📝 My Cooking Notes**, **★ Rate & Review** (defaults to 3+ reviews), **Nutrition Facts**, and **More [Craving] Recipes**.
  - **Full Multi-Page Views (SPA Routing):**
    - `🍳 My Kitchen`: Favorites, Weekly Meal Planner with Consolidated Grocery List & One-Click Instacart/Walmart export, Cooking Notes, and Dietary & Household Defaults.
    - `🧊 Fridge Matcher`: Interactive ingredient selector ranking recipes by fewest missing items.
    - `📚 SEO Category & Cuisine Hubs`: Triggered from Browse Category or footer links.
    - `➕ Submit Recipe`: Live zero-fluff recipe creator form.
    - `🛒 Grocery Price Compare & Artisanal Pantry`: ZIP-code store basket comparison + Chef's Pantry storefront.
    - `👑 Top Cooks & Creators` & `👤 Account Sign-In / JSON Backup`.
- `recipe-site-rules.md` — Locked design & architecture rules.
- `master-taxonomy.html` — Visual reference of all 18 cravings, 11 regions, 62 countries, 19 proteins, 26 veggies, 16 diets, and 4 icon style variations.
- `fetch_recipe_photos.py` — Optional Python script to populate `recipes_with_photos.json` using Pexels, Pixabay, and Wikimedia Commons APIs.
- `assets/default-dish-fallback.svg` & `assets/icon-sprite.svg` — Standalone vector assets.

---

## 3. Notes for Claude Code Review
1. **Single-File State Architecture:** All state (`ALL_RECIPES`, `favoriteRecipeIds`, `userNotesByRecipe`, `userReviewsByRecipe`, `mealPlanByDay`, `userPrefs`, `filterStackMode`, `visibleFilterControls`) persists in `localStorage` under `jtr_*` keys.
2. **Backend Readiness:** `ALL_RECIPES` is structured identically to `recipes.json` (exportable from the footer link `Export recipes.json`), making it trivial to swap the in-memory generator for a Supabase/PostgreSQL or static JSON API endpoint.
3. **Affiliate Guardrails:** Keep specialty pantry links strictly bounded between **1 minimum and 3 maximum** per recipe (`formatIngredientWithSpecialtyLinks`), and keep equipment items at a **minimum floor of 8** (`getMergedEquipment`).
