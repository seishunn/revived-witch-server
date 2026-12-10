# Выгрузка таблиц Chrono Gifts (时之赠礼, баннеры fn 18, пасс 39001–39016) из lua-таблиц клиента EN 0.2.2 в JSON для сервера.
# python -I -X utf8 export_gift_of_time.py <luaall> <out.json>
import json, re, sys, os

LUA = sys.argv[1]
OUT = sys.argv[2]

def parse_value(s, i):
    while s[i] in ' \t\r\n': i += 1
    if s.startswith('[=[', i):
        j = s.index(']=]', i)
        return s[i + 3:j], j + 3
    if s[i] == '{':
        i += 1
        arr = []
        while True:
            while s[i] in ' \t\r\n,': i += 1
            if s[i] == '}': return arr, i + 1
            v, i = parse_value(s, i)
            arr.append(v)
    m = re.compile(r'-?\d+(\.\d+)?').match(s, i)
    if m:
        t = m.group(0)
        return (float(t) if '.' in t else int(t)), m.end()
    m = re.compile(r'(true|false|nil)').match(s, i)
    if m:
        return {'true': True, 'false': False, 'nil': None}[m.group(1)], m.end()
    raise ValueError(s[i:i + 40])

def parse_record(s, i):
    # s[i] == '{'
    i += 1
    rec = {}
    while True:
        while s[i] in ' \t\r\n,': i += 1
        if s[i] == '}': return rec, i + 1
        m = re.compile(r'([A-Za-z_][A-Za-z0-9_]*)\s*=\s*').match(s, i)
        key = m.group(1)
        v, i = parse_value(s, m.end())
        rec[key] = v

def table(rel):
    s = open(os.path.join(LUA, 'data', rel + '.lua'), encoding='utf8').read()
    out = []
    for m in re.finditer(r'\[(\d+)\]\s*=\s*\{id\s*=', s):
        rec, _ = parse_record(s, m.start() + s[m.start():].index('{'))
        out.append(rec)
    out.sort(key=lambda r: r['id'])
    return out

def cvar(i):
    s = open(os.path.join(LUA, 'data', 'exceldata/var/cvarconfig.lua'), encoding='utf8').read()
    m = re.search(r'\[%d\]\s*=\s*\{id = %d, Value = \[=\[(.*?)\]=\]' % (i, i), s)
    return int(m.group(1))

data = {
    'passes': table('exceldata/activity/clittlebattlepass'),
    'rewards': table('exceldata/activity/clittlebattlepassreward'),
    'bosses': table('exceldata/activity/cbpbosshitboss'),
    'witch': table('exceldata/activity/cbpbosshitrole'),
    'jigsaw': table('exceldata/activity/cbpjigsaw'),
    'jigsawReward': table('exceldata/activity/cbpjigsawreward'),
    'maze': table('exceldata/activity/cbplabyrinth'),
    'mazeStart': table('exceldata/activity/cbplabyrinthstartreward'),
    'weekly': table('exceldata/activity/cweeklybonus'),
    'tasks': table('exceldata/mission/cbpdailytaskconfig'),
    'packages': table('exceldata/recharge/cpackage'),
    'maxLevel': cvar(120),
}
json.dump(data, open(OUT, 'w', encoding='utf8'), ensure_ascii=False, indent=1)
print({k: (len(v) if isinstance(v, list) else v) for k, v in data.items()})
