# JustTheRecipe — Locked Design & Architecture Rules

## 1. Header & Top Navigation (LOCKED)
- **Single Inline Row:** Brand logo (`JustTheRecipe` + slogan `No life stories. No pop-ups. Free forever.`) on the left and all 5 navigation pills (`🍽️ Discover`, `🧊 Fridge Matcher`, `🍳 My Kitchen`, `➕ Submit Recipe`, `👤 Log in` / `👤 Alex`) inline on the right on a single non-scrolling row.
- **Navigation Pill Styling:** Borderless, transparent background (including when active), with light-grey (`#F3F4F6`) background on hover.
- **User Profile US / Metric Setting:** Selectable inside User Profile (`Not Set`, `US Customary`, `Metric`). When set to `US Customary` or `Metric`, recipes auto-convert and hide the `US / Metric` button on the large card.
- **Filter By Inline Checkboxes (Option 3 Active + 4 Saved Stack Modes):** Right beside `Filter by:`, small light-grey inline checkboxes (`Cuisine`, `Protein`, `Veggies`, `Diet`, `Method`, `Time`, `Search`) selectively toggle each row and search bar, while preserving all 4 stack modes (`Idea 3: Checkboxes`, `Default: All Rows`, `Idea 1: Chip Switcher`, `Idea 2: Single-Row Popovers`).

## 2. Small Recipe Card Layout (LOCKED)
- **Top-Left Photo Badge:** `❤️ Favorite` pill shown **only** when the recipe is already favorited.
- **Top-Right Photo Badge:** `★★★★★ 👑` (or `👤`) when recommended; otherwise translucent white pill (`rgba(255,255,255,0.88)`) with `1.5px solid #111827` dark black border showing `★ rating (count)`.
- **Bottom-Left / Bottom-Right Photo Badges:** `Region` pill on left, `Flag + Country` pill on right.
- **Card Body Below 3-Line Clamped Title:**
  - Row 1: Column 1 = `Method` · Column 2 = `Vibe` (`craving`)
  - Row 2: Column 1 = `# ingredients · Serves #` · Column 2 = `$X.XX/srv`
  - Dotted Divider Line
  - Bottom Row: Column 1 = `Diet` · Column 2 = `⏱️ Cook Time`

## 3. Large Recipe Detail Card Layout (LOCKED)
- **Top Metadata Row:** Left = `Region`, `Country`, and inline `🤍 Favorite / ❤️ Favorited` toggle pill (`27px` height); Right = `Method` + `★★★★★ 👑`.
- **Single-Line Scaling & Time Bar:** `Prep`, `Cook`, `Total` chips + `Servings: [1x (#) ↻]` + `Est. $X.XX/serving ($Y.YY/recipe)`.
- **Ingredients Column (Left):**
  - Header: `Ingredients` + `📋 Copy List` + `🔆 Cook Mode` (opens full-screen step-by-step Cook Mode overlay with timers).
  - 1–3 dotted-underline artisanal pantry affiliate links per recipe.
  - **Order Ingredients:** Instacart primary bar + compact `Safeway.com`, `Walmart.com`, `Amazon.com` buttons (`padding: 2.25px 4.5px`).
  - **Equipment Used:** Minimum **8 equipment items** per recipe in a `#EFF6FF` light-blue box with `1px solid #1E3A8A` dark-blue border and `10px` rounded corners + bottom-right store links (`Amazon`, `Best Buy`, `Target`, `Walmart`).
- **Instructions Column (Right):**
  - Checkable steps + `🧊 Storage & Reheat` box + `📝 My Cooking Notes` box + `★ Rate & Review` box (defaulting to 3+ reviews).
- **Bottom Sections:** `Nutrition Facts` box + `More [Craving] Recipes` 3-card grid.
