import sqlite3
import json
import os
import re
import time
import urllib.parse
import urllib.request

# JUSTTHERECIPE — ROYALTY-FREE FOOD PHOTO MATCHER (DB VERSION)
DB_PATH = "/Users/timothymonahan/projects/justtherecipe/generator/recipes.db"

PEXELS_API_KEY = os.environ.get("PEXELS_API_KEY", "").strip()
PIXABAY_API_KEY = os.environ.get("PIXABAY_API_KEY", "").strip()

def build_photo_query(recipe) -> str:
    raw_title = (recipe.get("title") or "").strip()
    clean_dish = re.sub(
        r"^(Weeknight|20-Minute|One-Pan|Sheet-Pan|Skillet|Roasted|Seared|Garlic-Herb|Spiced|Zesty|Homestyle|Classic|Crispy|Quick|Signature|Garden-Fresh|Savory|Golden|2-Minute Microwave|Slow-Simmered)\s+",
        "",
        raw_title,
        flags=re.I,
    ).strip()
    if clean_dish:
        return f"{clean_dish} dish food"
    return f"{recipe.get('protein', 'healthy')} {recipe.get('craving', 'dinner')} food dish"

def query_wikimedia_commons(search_query: str):
    api_url = (
        "https://commons.wikimedia.org/w/api.php?action=query&generator=search"
        f"&gsrsearch={urllib.parse.quote('filetype:bitmap ' + search_query)}"
        "&gsrnamespace=6&gsrlimit=3&prop=imageinfo&iiprop=url|extmetadata&iiurlwidth=640&format=json"
    )
    req = urllib.request.Request(api_url, headers={"User-Agent": "JustTheRecipe/1.0"})
    try:
        with urllib.request.urlopen(req, timeout=10) as resp:
            data = json.loads(resp.read().decode("utf-8"))
            pages = (data.get("query") or {}).get("pages") or {}
            for page in pages.values():
                ii = (page.get("imageinfo") or [{}])[0]
                thumb = ii.get("thumburl") or ii.get("url")
                if thumb and not thumb.lower().endswith(".svg"):
                    return {"url": thumb, "source": "Wikimedia Commons"}
    except Exception:
        return None
    return None

def update_recipe_photo(conn, recipe_id, photo_data):
    if not photo_data:
        return
    cursor = conn.cursor()
    # We need a place to store the photo. Since the original table doesn't have a photo column,
    # we'll add one if it doesn't exist.
    try:
        cursor.execute("ALTER TABLE recipes ADD COLUMN photo_url TEXT")
    except sqlite3.OperationalError:
        pass # Column already exists

    cursor.execute("UPDATE recipes SET photo_url = ? WHERE id = ?", (photo_data['url'], recipe_id))

if __name__ == "__main__":
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    cursor = conn.cursor()
    cursor.execute("SELECT id, title, protein, craving FROM recipes")
    recipes = cursor.fetchall()

    print(f"Processing {len(recipes)} recipes for photos...")

    for i, r in enumerate(recipes):
        query = build_photo_query(r)
        print(f"[{i+1}/{len(recipes)}] Querying: {query}")

        photo = query_wikimedia_commons(query)
        # Here we would also query Pexels and Pixabay if keys were provided
        if PEXELS_API_KEY:
            # (Implement Pexels API call)
            pass
        if PIXABAY_API_KEY:
            # (Implement Pixabay API call)
            pass

        if photo:
            update_recipe_photo(conn, r['id'], photo)
            conn.commit()
            print(f"  Found: {photo['url']}")
        else:
            print("  No photo found.")

        time.sleep(1) # Rate limiting

    conn.close()
    print("Photo matching complete.")
