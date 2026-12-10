# Достаёт из Lua-таблиц клиента товары магазинов рождественского события и пишет JSON для сервера.
# Запуск: python export_christmas_shops.py <распакованный res/luacode.nekodata> <распакованный base/luacode.nekodata> <выходной json>
# Магазины (recharge.cshoptypeconfig): 28 — выразительность (cchrisexp), 29 — пение (cchrissing), 30 — ритм (cchrisdance).
import re, json, sys, os
res, base, out = sys.argv[1], sys.argv[2], sys.argv[3]

def table(name):
    for root in (res, base):
        p = os.path.join(root, 'data', 'exceldata', name + '.lua')
        if os.path.exists(p):
            return open(p, encoding='utf8').read()
    raise SystemExit('нет таблицы ' + name)

def records(text):
    starts = list(re.finditer(r'^\s*\[(\d+)\] = \{', text, re.M))
    for i, m in enumerate(starts):
        end = starts[i + 1].start() if i + 1 < len(starts) else len(text)
        yield int(m.group(1)), re.sub(r'\[=\[.*?\]=\]', '""', text[m.end():end], flags=re.S)

def num(body, key):
    m = re.search(r'(?<![A-Za-z_])' + key + r' = (-?\d+)', body)
    return int(m.group(1)) if m else None

shops = {}
for shop_id, name in ((28, 'recharge/cchrisexp'), (29, 'recharge/cchrissing'), (30, 'recharge/cchrisdance')):
    goods = []
    for i, b in records(table(name)):
        goods.append({'goodId': i, 'sort': num(b, 'Sort') or i, 'itemId': num(b, 'Items'), 'itemSum': num(b, 'Nums') or 1,
                      'moneyType': num(b, 'MoneyType'), 'price': num(b, 'DiscountPrice') or num(b, 'Price') or 0,
                      'limit': num(b, 'Stock') if num(b, 'Stock') is not None else -1})
    goods.sort(key=lambda g: (g['sort'], g['goodId']))
    shops[shop_id] = goods
json.dump(shops, open(out, 'w', encoding='utf8'), ensure_ascii=False, indent=1)
print({k: len(v) for k, v in shops.items()})
