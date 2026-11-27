# JustTheRecipe Project Guidelines

## Project Overview
**Tagline:** No life stories. No pop-ups. Free forever.
**Purpose:** A zero-fluff recipe site focusing on speed, utility, and a clean user experience.
**Deployment:** Zero-build static HTML5/CSS3/Vanilla JS.

## Tech Stack
- **Frontend:** Vanilla HTML5, CSS3, JavaScript (Single-page application architecture).
- **State Management:** `localStorage` using `jtr_*` keys (Single-file state architecture).
- **Backend (Optional):** Python for photo enrichment (`fetch_recipe_photos.py`).

## Locked Design Rules (See `recipe-site-rules.md` for details)
- **Header:** Single inline row with Logo and 5 navigation pills.
- **Small Recipe Cards:** Specific badge placements (Favorite top-left, Rating top-right, Region/Country bottom). Metadata grid with Method, Vibe, Ingredients, Serves, Cost, Diet, and Cook Time.
- **Large Recipe Detail Cards:** Top metadata row, scaling/time bar, Ingredients column (with copy list and Cook Mode), and Instructions column (with checkable steps).

## Development Workflow
- **Local Testing:**
  - Open `index.html` directly in a browser.
  - Or run: `python3 -m http.server 8080` and visit `http://localhost:8080`.
- **Deployment:** Upload `index.html` and `assets/` to Netlify, Vercel, Cloudflare Pages, or GitHub Pages.

## Maintenance & Tooling
- **Photo Enrichment:** Use `fetch_recipe_photos.py` to populate `recipes_with_photos.json` via Pexels, Pixabay, and Wikimedia Commons APIs.
- **Data Export:** Recipes can be exported as `recipes.json` from the footer link.
