# Достаёт из Lua-таблиц клиента бои и награды за очки рождественского события и пишет JSON для сервера.
# Запуск: python export_christmas.py <распакованный res/luacode.nekodata> <распакованный base/luacode.nekodata> <выходной json>
# Таблицы сервера (data/excel) устарели: у боёв другая добыча, нет одной награды за очки.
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

def num(b, k):
    m = re.search(r'(?<![A-Za-z_])' + k + r' = (-?\d+)', b); return int(m.group(1)) if m else None
def arr(b, k):
    m = re.search(r'(?<![A-Za-z_])' + k + r' = \{([^}]*)\}', b); return [int(x) for x in re.findall(r'-?\d+', m.group(1))] if m else []

battles = []
for i, b in records(table('dungeonselect/chexagonbattleconfig')):
    if num(b, 'eventid') != 18001: continue
    battles.append({'id': i, 'battleid': num(b, 'battleid'), 'battlesceneid': num(b, 'battlesceneid'), 'spirit': num(b, 'spirit'),
                    **{k: arr(b, k) for k in ('firstItems', 'firstItemNums', 'sureDropItems', 'sureDropItemsNums', 'mayDropItems', 'mayDropItemsNums')}})
collects = [{'id': i, 'collecttype': num(b, 'collecttype'), 'collectrequirenum': num(b, 'collectrequirenum'),
             'collectbonus': arr(b, 'collectbonus'), 'collectbonusnum': arr(b, 'collectbonusnum')}
            for i, b in records(table('dungeonselect/cchriscollect'))]
boost = [{'roleid': num(b, 'roleid'), 'boostcoin': arr(b, 'boostcoin'), 'percent': num(b, 'boostpercentage')}
         for i, b in records(table('activity/ceventboostrole')) if num(b, 'eventid') == 18001]
json.dump({'battles': battles, 'collects': collects, 'boost': boost}, open(out, 'w', encoding='utf8'), ensure_ascii=False, indent=1)
print('бои', len(battles), 'награды за очки', len(collects), 'куклы с бонусом', len(boost))
