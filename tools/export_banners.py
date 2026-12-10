# Достаёт из Lua-таблиц клиента список событий (баннеры и входы на главном экране, activity.cbannerandentrance)
# и пишет JSON для сервера и панели. Запуск:
#   python export_banners.py <распакованный res/luacode.nekodata> <распакованный base/luacode.nekodata> <выходной json>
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
        yield int(m.group(1)), text[m.end():end]

def num(b, k):
    m = re.search(r'(?<![A-Za-z_])' + k + r' = (-?\d+)', b); return int(m.group(1)) if m else None
def txt(b, k):
    m = re.search(r'(?<![A-Za-z_])' + k + r' = \[=\[(.*?)\]=\]', b, re.S); return m.group(1) if m else ''

rows = []
for i, b in records(table('activity/cbannerandentrance')):
    rows.append({'id': i, 'eventid': num(b, 'eventid'), 'fn': num(b, 'bannerfunction'), 'order': num(b, 'order'),
                 'bannertype': num(b, 'bannertype'), 'entrance': num(b, 'evententrancetype'),
                 'name': txt(b, 'bannername'), 'param': txt(b, 'functionparameter'), 'textId': num(b, 'activityTextID'),
                 'start': txt(b, 'bannerstart') or txt(b, 'entrancestart'), 'end': txt(b, 'bannerend') or txt(b, 'entranceend')})
json.dump(rows, open(out, 'w', encoding='utf8'), ensure_ascii=False, indent=1)
print('событий', len(rows))
