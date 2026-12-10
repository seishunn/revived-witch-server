# Достаёт из Lua-таблиц клиента аватары и рамки аватара и пишет JSON для сервера.
# Запуск: python export_heads.py <папка с распакованным res/luacode.nekodata> <папка base/luacode.nekodata> <выходной json>
# (распаковать: python nekotool.py x .../res/luacode.nekodata ПАПКА). Таблицы из res перекрывают base —
# важно брать именно то, что стоит в игре: таблицы из репозитория luacode-en-main отличаются.
#
# Аватар открывается:
#   «召唤人偶 X» (призвать куклу) и «人偶外观 X» (облик куклы) — когда кукла X есть у игрока;
#   «人偶突破 X» (прорыв куклы) — когда кукла X прорвана до уровня, на котором игра даёт новый облик;
#   «默认头像» — всегда; остальные (награды событий) — закрыты.
# Рамка открывается предметом unlockcondition (0 — всегда).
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

def num(body, key):
    m = re.search(r'(?<![A-Za-z_])' + key + r' = (-?\d+)', body)
    return int(m.group(1)) if m else None

def txt(body, key):
    m = re.search(r'(?<![A-Za-z_])' + key + r' = \[=\[(.*?)\]=\]', body, re.S)
    return m.group(1) if m else ''

roles_by_name = {}
break_type = {}
for i, b in records(table('role/roleconfig')):
    name = txt(b, 'name')
    if name and name != '废弃':
        roles_by_name.setdefault(name, []).append(i)
    break_type[i] = num(b, 'breakType')

skin_break = {}  # breakType -> первый уровень прорыва, на котором даётся облик
for i, b in records(table('role/crolebreakcfg')):
    t, lv, skin = num(b, 'breakType'), num(b, 'breaklv'), num(b, 'skinID')
    if skin and (t not in skin_break or lv < skin_break[t]):
        skin_break[t] = lv

KINDS = {'召唤人偶': 'role', '人偶外观': 'skin', '人偶突破': 'break'}
# в описаниях аватаров имя иногда написано иначе, чем в таблице кукол
ALIASES = {'奈莫茜': [14], '偶像芙洛莱': [95]}
for k, v in ALIASES.items(): roles_by_name.setdefault(k, v)
avatars, unmatched = [], []
for i, b in records(table('headphoto/cheadphotoconfig')):
    desc = txt(b, 'description').strip()
    head, _, rest = desc.partition(' ')
    kind = KINDS.get(head)
    if desc == '默认头像':
        avatars.append({'id': i, 'kind': 'default'})
    elif kind and rest.strip() in roles_by_name:
        avatars.append({'id': i, 'kind': kind, 'roles': roles_by_name[rest.strip()]})
    else:
        avatars.append({'id': i, 'kind': 'other'})
        unmatched.append((i, desc))

frames = [{'id': i, 'item': num(b, 'unlockcondition') or 0, 'visible': num(b, 'unlockvisibleornot') or 0}
          for i, b in records(table('headphoto/cheadphotoframeconfig'))]
breakLv = {str(r): skin_break.get(t, 1) for r, t in break_type.items()}

json.dump({'avatars': avatars, 'frames': frames, 'breakLv': breakLv}, open(out, 'w', encoding='utf8'), ensure_ascii=False)
kinds = {}
for a in avatars: kinds[a['kind']] = kinds.get(a['kind'], 0) + 1
print('аватары', kinds, 'рамки', len(frames))
for i, d in unmatched: print('  без куклы:', i, d)
