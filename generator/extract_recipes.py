import json
import sqlite3
import re
import os

def extract_recipes_from_html(html_path):
    with open(html_path, 'r', encoding='utf-8') as f:
        content = f.read()

    match = re.search(r'const ALL_RECIPES = (\[.*?\]);', content, re.DOTALL)
    if not match:
        raise ValueError("Could not find ALL_RECIPES array in index.html")

    raw_data = match.group(1)

    # Convert JS object notation to JSON
    # 1. Quote unquoted keys: find words followed by a colon
    # This regex looks for words at the start of an object or after a comma/bracket
    json_data = re.sub(r'(\s*)([a-zA-Z_][a-zA-Z0-9_]*)\s*:', r'\1"\2":', raw_data)

    # 2. Clean up trailing commas in arrays/objects
    json_data = re.sub(r',\s*([\]}])', r'\1', json_data)

    try:
        return json.loads(json_data)
    except json.JSONDecodeError as e:
        print(f"JSON Decode Error: {e}")
        print("Raw data snippet:", json_data[:200])
        raise

def setup_database(recipes, db_path):
    conn = sqlite3.connect(db_path)
    cursor = conn.cursor()

    cursor.execute('''
        CREATE TABLE IF NOT EXISTS recipes (
            id TEXT PRIMARY KEY,
            title TEXT,
            craving TEXT,
            region TEXT,
            country TEXT,
            protein TEXT,
            veggies TEXT,
            diets TEXT,
            prep TEXT,
            cook TEXT,
            total TEXT,
            total_minutes INTEGER,
            servings INTEGER,
            cost_per_serving REAL,
            rating REAL,
            rating_count INTEGER,
            recommended BOOLEAN,
            calories INTEGER,
            nutrition TEXT,
            equipment TEXT,
            ingredients TEXT,
            steps TEXT
        )
    ''')

    for r in recipes:
        cursor.execute('''
            INSERT OR REPLACE INTO recipes VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
        ''', (
            r.get('id'),
            r.get('title'),
            r.get('craving'),
            r.get('region'),
            r.get('country'),
            r.get('protein'),
            json.dumps(r.get('veggies', [])),
            json.dumps(r.get('diets', [])),
            r.get('prep'),
            r.get('cook'),
            r.get('total'),
            r.get('totalMinutes'),
            r.get('servings'),
            r.get('costPerServing'),
            r.get('rating'),
            r.get('ratingCount'),
            r.get('recommended'),
            r.get('calories'),
            json.dumps(r.get('nutrition', {})),
            json.dumps(r.get('equipment', [])),
            json.dumps(r.get('ingredients', [])),
            json.dumps(r.get('steps', []))
        ))

    conn.commit()
    conn.close()
    print(f"Successfully migrated {len(recipes)} recipes to {db_path}")

if __name__ == "__main__":
    html_file = "/Users/timothymonahan/projects/justtherecipe/index.html"
    db_file = "/Users/timothymonahan/projects/justtherecipe/generator/recipes.db"

    try:
        recipes = extract_recipes_from_html(html_file)
        setup_database(recipes, db_file)
    except Exception as e:
        print(f"Error: {e}")
