# Выгружает места случайных объектов этажей (жилы маны, алтари лечения) из разметки карт игры:
# <карта>_randomItem.xml — точки (клетки); соседние (по стороне) клетки — одна группа.
# Запуск: python export_randomitems.py <выход randomitemcells.json> <источник> [<источник> ...]
#   источник — mapdata.nekodata или папка с xml.*.assetbundle; следующий перекрывает предыдущий (как export_maps.py).
# Результат: {карта: [[[x, z], ...], ...]} — группы в порядке первой точки в файле, клетки — как в файле.
import sys, os, re, json, tempfile, subprocess
import UnityPy
out, sources = sys.argv[1], sys.argv[2:]
here = os.path.dirname(os.path.abspath(__file__))
maps = {}
for src in sources:
    if os.path.isdir(src): tmp = src
    else:
        tmp = tempfile.mkdtemp()
        subprocess.run([sys.executable, os.path.join(here, 'nekotool.py'), 'x', src, tmp], check=True, stdout=subprocess.DEVNULL)
    for f in sorted(os.listdir(tmp)):
        if not f.endswith('.assetbundle'): continue
        for o in UnityPy.load(os.path.join(tmp, f)).objects:
            if o.type.name != 'TextAsset': continue
            d = o.read()
            if not d.m_Name.endswith('_randomItem'): continue
            s = d.m_Script if isinstance(d.m_Script, str) else d.m_Script.decode('utf8', 'replace')
            pts = [(int(x), int(z)) for x, z in re.findall(r'<Point>\s*<Position>\s*<x>(-?\d+)</x>\s*<y>-?\d+</y>\s*<z>(-?\d+)</z>', s)]
            left, groups = set(pts), []
            for p in pts:
                if p not in left: continue
                g, stack = [], [p]
                left.discard(p)
                while stack:
                    c = stack.pop(); g.append(c)
                    for n in ((c[0]+1, c[1]), (c[0]-1, c[1]), (c[0], c[1]+1), (c[0], c[1]-1)):
                        if n in left: left.discard(n); stack.append(n)
                g.sort(key=lambda c: pts.index(c))
                groups.append([list(c) for c in g])
            maps[d.m_Name[:-len('_randomItem')]] = groups
json.dump(maps, open(out, 'w', encoding='utf8'), separators=(',', ':'))
print(len(maps), 'карт ->', out)
