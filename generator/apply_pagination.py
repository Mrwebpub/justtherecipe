import sqlite3
import json
import os
import re

def bake_pagination_logic(html_path):
    with open(html_path, 'r', encoding='utf-8') as f:
        content = f.read()

    new_render_fn = """function renderRecipes() {
  const list = ALL_RECIPES.filter(r => (state.craving==="All"||r.craving===state.craving) && (state.region==="All"||r.region===state.region) && (state.country==="All"||r.country===state.country) && (state.protein==="All"||r.protein===state.protein) && (state.veggie==="All"||r.veggies.includes(state.veggie)) && (state.diet==="All"||r.diets.includes(state.diet)) && (!state.search || r.title.toLowerCase().includes(state.search.toLowerCase())));
  document.getElementById("results-count").textContent = `Showing ${list.length} recipes`;
  const start = (state.page - 1) * state.perPage;
  const end = start + state.perPage;
  const paginatedList = list.slice(start, end);
  document.getElementById("recipe-grid").innerHTML = paginatedList.map(r => `
    <article class="recipe-card-item" onclick="openRecipeDetail('${r.id}')">
      <div class="card-photo-header">
        <img src="${getDishFallbackSvg(r)}" alt="${escapeHtml(r.title)}"/>
        <div class="card-photo-badges">
          ${favoriteRecipeIds.has(r.id) ? `<span class="card-photo-pill fav-top-pill">❤️ Favorite</span>` : `<span></span>`}
          ${r.recommended ? `<span class="card-photo-pill rec-top-pill">★★★★★&nbsp;&nbsp;👑</span>` : `<span class="card-photo-pill rating-top-pill">★ ${r.rating} (${r.ratingCount})</span>`}
        </div>
        <div class="card-photo-bottom-row">
          <span class="card-photo-pill region-badge">${escapeHtml(r.region)}</span>
          <span class="card-photo-pill">${COUNTRY_FLAGS[r.country]||"🌍"} ${escapeHtml(r.country)}</span>
        </div>
      </div>
      <div class="card-body">
        <h3 class="card-title">${escapeHtml(r.title)}</h3>
        <div class="card-details-grid">
          <div class="card-col-left"><span class="card-method-pill">Skillet / One-Pan</span></div>
          <div class="card-col-right"><span class="card-vibe-pill">${escapeHtml(r.craving)}</span></div>
          <div class="card-col-left"><span class="card-ing-text">${r.ingredients.length} ingredients &middot; Serves ${r.servings}</span></div>
          <div class="card-col-right"><span class="card-cost-chip">$${r.cost_per_serving.toFixed(2)}/srv</span></div>
        </div>
        <div class="card-footer-row">
          <span class="card-diet-badge">${escapeHtml(r.diets[0]||"")}</span>
          <span class="card-time-line">⏱️ ${escapeHtml(r.total)}</span>
        </div>
      </div>
    </article>
  `).join("");
  const totalPages = Math.ceil(list.length / state.perPage);
  document.getElementById("page-indicator").textContent = `Page ${state.page} of ${totalPages || 1}`;
  document.getElementById("prev-page-btn").disabled = state.page <= 1;
  document.getElementById("next-page-btn").disabled = state.page >= totalPages;
}"""

    # find function renderRecipes() { ... }
    start_idx = content.find('function renderRecipes() {')
    if start_idx != -1:
        brace_count = 0
        end_idx = -1
        for i in range(start_idx, len(content)):
            if content[i] == '{':
                brace_count += 1
            elif content[i] == '}':
                brace_count -= 1
                if brace_count == 0:
                    end_idx = i + 1
                    break
        if end_idx != -1:
            content = content[:start_idx] + new_render_fn + content[end_idx:]

    with open(html_path, 'w', encoding='utf-8') as f:
        f.write(content)

if __name__ == "__main__":
    html_path = "/Users/timothymonahan/projects/justtherecipe/deploy_me/index.html"
    try:
        bake_pagination_logic(html_path)
        print("Successfully applied pagination logic to deploy_me/index.html")
    except Exception as e:
        print(f"Error: {e}")
