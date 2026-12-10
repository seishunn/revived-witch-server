# Выгружает сетки карт (какие клетки проходимы) из mapdata игры — для схемы этажа в панели («Награды» → «Карта»).
# Запуск: python export_maps.py <выход mapgrids.json> <источник> [<источник> ...]
#   источник — mapdata.nekodata или папка с xml.*.assetbundle; следующий перекрывает предыдущий.
#   Полный набор (с прологом FirstScene и W4) — mapdata.nekodata полной сборки игры; в gamedata/main/base и res
#   лежат только части. Пример: python export_maps.py mapgrids.json full/mapdata.nekodata gamedata/main/base/resources/mapdata.nekodata gamedata/main/res/resources/mapdata.nekodata
# Берётся <карта>_block.xml (Point Type="true" — стена; клетки без точки — пол).
# Результат: {карта: {w, h, rows: ["#..#", ...]}} — rows[z][x], z = 0 — первая строка.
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
    for f in os.listdir(tmp):
        if not f.endswith('.assetbundle'): continue
        for o in UnityPy.load(os.path.join(tmp, f)).objects:
            if o.type.name != 'TextAsset': continue
            d = o.read()
            if not d.m_Name.endswith('_block'): continue
            s = d.m_Script if isinstance(d.m_Script, str) else d.m_Script.decode('utf8', 'replace')
            size = re.search(r'<Size>\s*<width>(\d+)</width>\s*<height>(\d+)</height>', s)
            w, h = int(size.group(1)), int(size.group(2))
            g = [['.'] * w for _ in range(h)]
            for t, x, z in re.findall(r'<Point Type="(\w+)">\s*<x>(-?\d+)</x>\s*<y>-?\d+</y>\s*<z>(-?\d+)</z>', s):
                x, z = int(x), int(z)
                if 0 <= x < w and 0 <= z < h and t == 'true': g[z][x] = '#'
            maps[d.m_Name[:-len('_block')]] = {'w': w, 'h': h, 'rows': [''.join(r) for r in g]}
json.dump(maps, open(out, 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':'))
print(len(maps), 'карт ->', out)
