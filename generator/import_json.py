import json
import sqlite3
import os
import glob

def load_json_to_db(json_paths, db_path):
    conn = sqlite3.connect(db_path)
    cursor = conn.cursor()

    # Ensure table exists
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

    total_imported = 0
    for path in json_paths:
        print(f"Loading {path}...")
        try:
            with open(path, 'r', encoding='utf-8') as f:
                data = json.load(f)

                # Handle if the JSON is a list of recipes or a dict containing a list
                recipes = []
                if isinstance(data, list):
                    recipes = data
                elif isinstance(data, dict):
                    # Look for common keys like 'recipes' or 'data'
                    for key in ['recipes', 'data', 'items']:
                        if key in data and isinstance(data[key], list):
                            recipes = data[key]
                            break
                    if not recipes and len(data) == 1:
                        # If it's a single recipe
                        recipes = [data]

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
                    total_imported += 1
        except Exception as e:
            print(f"Error loading {path}: {e}")

    conn.commit()
    conn.close()
    print(f"Successfully imported {total_imported} recipes into {db_path}")

if __name__ == "__main__":
    # Look for all json files in Downloads
    json_files = glob.glob("/Users/timothymonahan/Downloads/*.json")
    db_file = "/Users/timothymonahan/projects/justtherecipe/generator/recipes.db"

    load_json_to_db(json_files, db_file)
