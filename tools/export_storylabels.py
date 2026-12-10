# Подписи сюжетных сценок для перемотки в панели (src/data/excel/event/storylabels.json).
# python export_storylabels.py <папка lua клиента (data/...)> <выход.json> <tl1.json> [tl2.json …]
#   tlN.json — {имя таймлайна: [[время, метод, [аргументы]], …]} (выгрузка таймлайнов клиента)
import re, sys, json
base, out, tls = sys.argv[1].replace(chr(92), '/').rstrip('/') + '/', sys.argv[2], sys.argv[3:]
rd = lambda p: open(base + p, encoding='utf8').read()
words = {int(a): b for a, b in re.findall(r'\[(\d+)\] = \{id = \d+, text = \[=\[(.*?)\]=\]', rd('exceldata/dialog/cworddialogue_en.lua'), re.S)}
chat = {int(i): (int(t), [int(x) for x in n.split(',')]) for i, n, t in
        re.findall(r'\[(\d+)\] = \{id = \d+,.*?nameTextID = \{([^}]*)\}.*?contentTextID = (-?\d+)', rd('exceldata/dialog/cdramachatlist.lua'))}
conf = {int(i): l for i, l in re.findall(r'\[(\d+)\] = \{id = \d+, dialogList = \[=\[(.*?)\]=\]', rd('exceldata/dialog/cdramachatconfig.lua'))}
timeline = {int(i): p for i, p in re.findall(r'\[(\d+)\] = \{id = \d+, Name = \d+, Path = \[=\[(.*?)\]=\]', rd('exceldata/timeline/ctimelineconfig.lua') + rd('exceldata/timeline/ctimelinedynamic.lua'))}
tl = {}
for f in tls:
    for k, v in json.load(open(f, encoding='utf8')).items(): tl[k.lower()] = v
clean = lambda s: re.sub(r'<[^>]+>|\$B\$', ' ', s or '').strip()

def line(cid):
    for part in (conf.get(cid) or '').split(','):
        m = re.match(r'(\d+)(?:-(\d+))?$', part.strip())
        if not m: continue
        for i in range(int(m[1]), int(m[2] or m[1]) + 1):
            t, names = chat.get(i, (-1, []))
            if t > 0 and clean(words.get(t)):
                who = next((clean(words.get(n)) for n in names if n != 202064 and clean(words.get(n))), '')
                return (who + ': ' if who else '') + clean(words[t])
    return ''

src = rd('dungeondata/event/ceffectconfig.lua')
parts = re.split(r'\n\s*\[(\d+)\] = function\(args\)', src)
effects = {int(parts[i]): parts[i + 1] for i in range(1, len(parts), 2)}
res = {}
for i, e in re.findall(r'\[(\d+)\] = \{id = \d+, condition = -?\d+, effect = (\d+)', rd('exceldata/event/ceventconfig.lua')):
    body = effects.get(int(e), '')
    text, jump, kinds = '', 0, []
    for m, a in re.findall(r'EffectFactory\.Create(\w+?)Effect\((\d*)', body):
        if m == 'Timeline' and a:
            for _, meth, args in [x[:3] for x in tl.get(timeline.get(int(a), '').lower(), []) if len(x) > 2]:
                if meth == 'StartNPCChat' and not text: text = line(int(args[0]))
                if meth == 'JumpToScene': jump = int(args[0])
        elif 'Chat' in m and a and not text: text = line(int(a))
        kinds.append(m + (a and ':' + a))
    b = next((int(k.split(':')[1]) for k in kinds if k.startswith('Battle:')), 0)
    kinds = [k.split(':')[0] for k in kinds if k.split(':')[0] not in ('Composed', 'Freeze', 'Thaw', 'Custom', 'Delay')]
    r = {}
    if text: r['text'] = text[:140]
    if b: r['battle'] = b
    if jump: r['jump'] = jump
    r['kind'] = sorted(set(kinds))[:4]
    res[int(i)] = r
json.dump({'Data': res}, open(out, 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':'))
print(len(res), 'событий, с текстом', sum('text' in r for r in res.values()), 'с боем', sum('battle' in r for r in res.values()))
