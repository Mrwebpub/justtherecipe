import sqlite3
import json
import os

def get_metadata_for_index(db_path):
    conn = sqlite3.connect(db_path)
    conn.row_factory = sqlite3.Row
    cursor = conn.cursor()
    cursor.execute('SELECT * FROM recipes')
    rows = cursor.fetchall()
    conn.close()

    index = []
    for row in rows:
        r = dict(row)
        # Only keep metadata needed for the main page grid and filters
        # We load ingredients just to get the count, then discard the list
        try:
            ings = json.loads(r.get('ingredients', '[]'))
            ing_count = len(ings)
        except:
            ing_count = 0

        index.append({
            "id": r['id'],
            "title": r['title'],
            "craving": r['craving'],
            "region": r['region'],
            "country": r['country'],
            "protein": r['protein'],
            "veggies": json.loads(r['veggies']) if isinstance(r['veggies'], str) else r['veggies'],
            "diets": json.loads(r['diets']) if isinstance(r['diets'], str) else r['diets'],
            "total": r['total'],
            "rating": r['rating'],
            "ratingCount": r['rating_count'],
            "recommended": r['recommended'],
            "costPerServing": r['cost_per_serving'],
            "servings": r['servings'],
            "ingredientsCount": ing_count
        })
    return index

if __name__ == "__main__":
    db_path = "/Users/timothymonahan/projects/justtherecipe/generator/recipes.db"
    index_out = "/Users/timothymonahan/projects/justtherecipe/deploy_me/js/recipe-index.js"

    try:
        index_data = get_metadata_for_index(db_path)
        with open(index_out, 'w', encoding='utf-8') as f:
            f.write(f"const RECIPE_INDEX = {json.dumps(index_data)};\n")
        print(f"Successfully created recipe-index.js with {len(index_data)} entries.")
    except Exception as e:
        print(f"Error: {e}")
