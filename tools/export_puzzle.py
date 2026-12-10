# Выгрузка таблиц событий-пазлов (Memory Shards, 11001–11008) из lua-таблиц клиента EN 0.2.2 в JSON для сервера.
# python -I -X utf8 export_puzzle.py <luaall> <out.json>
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
data = {
    'pieces': table('exceldata/activity/cjigsawconfig'),
    'resource': table('exceldata/activity/cjigsawresourceconfig'),
    'missions': table('exceldata/mission/cjigsawmissionconfig'),
    'awards': table('exceldata/mission/cjigsawmissionaward'),
    'albums': table('exceldata/handbook/calbumconfig'),
}
for r in data['missions']: r.pop('missionname', None)
json.dump(data, open(OUT, 'w', encoding='utf8'), ensure_ascii=False, indent=1)
print({k: len(v) for k, v in data.items()})
