import os

file_path = '/Users/timothymonahan/projects/justtherecipe/index.html'
with open(file_path, 'r', encoding='utf-8') as f:
    lines = f.readlines()

new_lines = []
skip = False
for line in lines:
    if 'function openRecipeDetail(id) {' in line:
        new_lines.append('    function openRecipeDetail(id) {\n')
        new_lines.append('      const slug = id.replace(\'rec-\', \'\').replace(\' \', \'-\').toLowerCase();\n')
        new_lines.append('      window.location.href = `recipes/${slug}.html`;\n')
        new_lines.append('    }\n')
        skip = True
    elif skip and line.strip() == '}':
        # We've reached the end of the function, stop skipping
        skip = False
    elif not skip:
        new_lines.append(line)

with open(file_path, 'w', encoding='utf-8') as f:
    f.writelines(new_lines)
