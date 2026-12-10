"""Иконки предметов, пакетов алмазов и картинки нарядов для веб-панели (вкладка «Магазин» и другие списки предметов).

  python export_itemicons.py GAMEDATA XAPK OUTDIR

Предмет -> item.citemattr.icon, наряд -> role.cskin.shapeID -> npc.cnpcshape.bustID (или lihuiID), пакеты алмазов — картинки 11423…
Результат: OUTDIR/<номер картинки>.webp и OUTDIR/index.json {items: {предмет: картинка}, skins: {наряд: картинка}}.
Нужны UnityPy и Pillow.
"""
import json
import os
import sys
import tempfile

import UnityPy

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import rwtext  # noqa: E402
from export_portraits import Archive, apk_ui  # noqa: E402

DIAMONDS = [11423, 11424, 11425, 11426, 11702, 11703, 11704]


def main(gamedata, xapk, outdir):
    cache = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "SLeepRW-Public", "settings", "cache")
    p = rwtext.res_paths(gamedata)
    with tempfile.TemporaryDirectory() as tmp:
        rwtext.extract_quiet(rwtext.pristine(p), tmp)
        ex = os.path.join(tmp, "data", "exceldata")
        items = rwtext.lua_rows(os.path.join(ex, "item", "citemattr.lua"), "icon")
        skins = rwtext.lua_rows(os.path.join(ex, "role", "cskin.lua"), "shapeID")
        shapes = rwtext.lua_rows(os.path.join(ex, "npc", "cnpcshape.lua"), "bustID", "lihuiID")
        images = rwtext.lua_rows(os.path.join(ex, "ui", "cimagepath.lua"), "assetName", "assetBundle")
    archives = [Archive(os.path.join(gamedata, "main", w, "resources", f)) for f in ("en_ui.nekodata", "ui.nekodata") for w in ("res", "base")]
    archives.append(Archive(apk_ui(xapk, cache)))
    os.makedirs(outdir, exist_ok=True)
    saved, sizes = {}, {}

    def save(pic, limit):
        if not pic or int(pic) <= 0:
            return False
        if pic in saved:
            return saved[pic]
        saved[pic] = False
        img = images.get(pic) or {}
        if not img.get("assetName"):
            return False
        bundle = img["assetBundle"].split("/", 1)[-1]
        raw = next((b for b in (a.read(bundle) for a in archives) if b), None)
        if not raw:
            return False
        objs = list(UnityPy.load(raw).objects)
        for kind in ("Sprite", "Texture2D"):
            for o in objs:
                if o.type.name != kind:
                    continue
                d = o.read()
                if d.m_Name.lower() == img["assetName"].lower():
                    im = d.image.convert("RGBA")
                    sizes.setdefault(limit, {}).setdefault(str(im.size), 0)
                    sizes[limit][str(im.size)] += 1
                    im.thumbnail((limit, limit))
                    im.save(os.path.join(outdir, f"{pic}.webp"), quality=84)
                    saved[pic] = True
                    return True
        return False

    index = {"items": {}, "skins": {}}
    miss = {"items": [], "skins": [], "diamonds": [d for d in DIAMONDS if not save(d, 200)]}
    for i, r in sorted(items.items()):
        if save(r.get("icon"), 112):
            index["items"][i] = r["icon"]
        else:
            miss["items"].append(i)
    for s, r in sorted(skins.items()):
        sh = shapes.get(r.get("shapeID")) or {}
        pic = next((n for n in (sh.get("bustID"), sh.get("lihuiID")) if save(n, 420)), None)
        if pic:
            index["skins"][s] = pic
        else:
            miss["skins"].append(s)
    json.dump(index, open(os.path.join(outdir, "index.json"), "w"), separators=(",", ":"))
    print(json.dumps({"ok": True, "items": len(index["items"]), "skins": len(index["skins"]), "pictures": sum(saved.values()), "missing": miss,
                      "sizes": {k: sorted(v.items(), key=lambda x: -x[1])[:5] for k, v in sizes.items()}}))


if __name__ == "__main__":
    main(*sys.argv[1:4])
