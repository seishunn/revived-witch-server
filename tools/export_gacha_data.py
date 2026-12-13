# Достаёт из Lua-таблиц клиента данные для призыва и пишет JSON для сервера.
# Запуск: python export_gacha_data.py <папка luaall/data/exceldata> <выходной json>
import re, json, sys
src, out = sys.argv[1], sys.argv[2]

def records(path):
    s = open(path, encoding='utf8').read()
    for m in re.finditer(r'^\s*\[(\d+)\] = \{(.*)\},?\s*$', s, re.M):
        yield int(m.group(1)), m.group(2)

def num(body, key):
    m = re.search(r'(?<![A-Za-z_])' + key + r' = (-?\d+)', body)
    return int(m.group(1)) if m else None

def nums(body, key):
    m = re.search(r'(?<![A-Za-z_])' + key + r' = \{([^}]*)\}', body)
    return [int(x) for x in re.findall(r'-?\d+', m.group(1))] if m else []

def text(body, key):
    m = re.search(r'(?<![A-Za-z_])' + key + r' = \[=\[(.*?)\]=\]', body)
    return m.group(1) if m else ''

data = {
    # kind — тип баннера (poolNameTextID: Soul / Awakening / Dreamland / Exclusive / Element Summon): счётчик гарантии общий
    # для баннеров одного типа; ur / up — есть ли гарантия UR (waterLevelType 2) и куклы баннера (waterLevelType2 1)
    'pools': [{'id': i, 'type': num(b, 'cardpooltype'), 'up': num(b, 'roleshow'), 'name': text(b, 'poolName'),
               'kind': num(b, 'poolNameTextID'), 'urGuarantee': num(b, 'waterLevelType') == 2, 'upGuarantee': num(b, 'waterLevelType2') == 1,
               **({'halfPriceTen': True} if num(b, 'discountText') == 1802123 else {})}
              for i, b in records(src + '/item/ccardpool.lua')],
    'roles': [{'id': i, 'rarity': num(b, 'rarity'), 'name': text(b, 'name')} for i, b in records(src + '/role/roleconfig.lua')],
    'roleItems': [{'id': i, 'roleid': num(b, 'roleid')} for i, b in records(src + '/item/croleitem.lua')],
    'skins': [i for i, b in records(src + '/role/croleskin.lua')],
    'cardGetItem': [{'id': i, 'item1': num(b, 'item1'), 'num1': num(b, 'num1'), 'item2': num(b, 'item2'), 'num2': num(b, 'num2')} for i, b in records(src + '/item/ccardgetitem.lua')],
}
role_item_ids = {r['id'] for r in data['roleItems']}
roles = {r['id'] for r in data['roles']}
items = {i for i, b in records(src + '/item/citemattr.lua') if num(b, 'itemtypeid') == 107}
data['uniqueEquipment'] = [
    {'itemId': i, 'roleId': num(b, 'roleid')}
    for i, b in records(src + '/item/cuniqueequipitem.lua')
    if i in items and num(b, 'roleid') in roles
]
data['resolve'] = {str(i): {'items': nums(b, 'resolvegetitem'), 'nums': nums(b, 'resolvegetitemnum')}
                   for i, b in records(src + '/item/citemattr.lua') if i in role_item_ids}
json.dump(data, open(out, 'w', encoding='utf8'), ensure_ascii=False, indent=1)
print({k: len(v) for k, v in data.items()})
