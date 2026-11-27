import sqlite3
import json
import os
from jinja2 import Environment, FileSystemLoader

def get_recipes_from_db(db_path):
    conn = sqlite3.connect(db_path)
    conn.row_factory = sqlite3.Row
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM recipes")
    rows = cursor.fetchall()
    conn.close()

    recipes = []
    for row in rows:
        recipe = dict(row)
        # Deserialize JSON columns
        recipe['veggies'] = json.loads(recipe['veggies'])
        recipe['diets'] = json.loads(recipe['diets'])
        recipe['nutrition'] = json.loads(recipe['nutrition'])
        recipe['equipment'] = json.loads(recipe['equipment'])
        recipe['ingredients'] = json.loads(recipe['ingredients'])
        recipe['steps'] = json.loads(recipe['steps'])
        recipes.append(recipe)
    return recipes

def generate_static_pages(db_path, template_path, output_dir):
    # Setup Jinja2 environment
    template_dir = os.path.dirname(template_path)
    env = Environment(loader=FileSystemLoader(template_dir))
    template = env.get_template(os.path.basename(template_path))

    # Ensure output directory exists
    os.makedirs(output_dir, exist_ok=True)
    os.makedirs(os.path.join(output_dir, "recipes"), exist_ok=True)

    recipes = get_recipes_from_db(db_path)

    for recipe in recipes:
        # Create a slug from the title or use the ID
        slug = recipe['id'].replace('rec-', '').replace(' ', '-').lower()
        output_file = os.path.join(output_dir, "recipes", f"{slug}.html")

        # Render template
        html_content = template.render(recipe)

        with open(output_file, 'w', encoding='utf-8') as f:
            f.write(html_content)

    print(f"Generated {len(recipes)} static pages in {output_dir}/recipes/")

if __name__ == "__main__":
    db_path = "/Users/timothymonahan/projects/justtherecipe/generator/recipes.db"
    template_path = "/Users/timothymonahan/projects/justtherecipe/generator/template.html"
    output_dir = "/Users/timothymonahan/projects/justtherecipe/dist"

    try:
        generate_static_pages(db_path, template_path, output_dir)
    except Exception as e:
        print(f"Error: {e}")
