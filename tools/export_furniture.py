# Достаёт из Lua-таблиц клиента мебель и темы домика ведьмы и пишет JSON для сервера.
# Запуск: python export_furniture.py <папка luacode/data/exceldata> <выходной json>
import re, json, sys
src, out = sys.argv[1], sys.argv[2]

def records(path):
    # запись может занимать несколько строк (переносы в текстах) — режем по началу следующей записи
    s = open(path, encoding='utf8').read()
    starts = list(re.finditer(r'^\s*\[(\d+)\] = \{', s, re.M))
    for i, m in enumerate(starts):
        end = starts[i + 1].start() if i + 1 < len(starts) else len(s)
        body = re.sub(r'\[=\[.*?\]=\]', '""', s[m.end():end], flags=re.S)  # тексты не нужны
        yield int(m.group(1)), body

def num(body, key):
    m = re.search(r'(?<![A-Za-z_])' + key + r' = (-?\d+)', body)
    return int(m.group(1)) if m else None

def nums(body, key):
    m = re.search(r'(?<![A-Za-z_])' + key + r' = \{([^}]*)\}', body)
    return [int(x) for x in re.findall(r'-?\d+', m.group(1))] if m else []

limits = {i: {'max': num(b, 'Maxlimit'), 'upper': num(b, 'Upperlimit'), 'sort': num(b, 'Sort')}
          for i, b in records(src + '/recharge/cfurnituretheme.lua')}
data = {
    'furniture': [{'id': i, 'comfort': num(b, 'comfortPoint') or 0, 'type': num(b, 'type')}
                  for i, b in records(src + '/item/cfurnitureitem.lua')],
    'themes': [{'id': i, 'items': nums(b, 'items'), 'show': num(b, 'showornot'), **limits.get(i, {})}
               for i, b in records(src + '/courtyard/cdormfurnituregroup.lua')],
}
json.dump(data, open(out, 'w', encoding='utf8'), ensure_ascii=False, indent=1)
print({k: len(v) for k, v in data.items()})
