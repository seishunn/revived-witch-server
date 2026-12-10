"""Картинки событий для веб-панели (вкладка «События»).

  python export_eventpics.py GAMEDATA XAPK OUTDIR

Баннер события берётся из таблицы activity.cbannerandentrance: bannerpicid (баннер на главном экране),
если его нет — pictureID (картинка в списке событий). Одинаковые картинки сохраняются один раз.
Результат: OUTDIR/<номер картинки>.webp и OUTDIR/index.json {номер события: номер картинки}.
Нужны UnityPy и Pillow.
"""
import json
import os
import re
import sys
import tempfile

import UnityPy

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import rwtext  # noqa: E402
from export_portraits import Archive, apk_ui  # noqa: E402


def main(gamedata, xapk, outdir):
    cache = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "SLeepRW-Public", "settings", "cache")
    p = rwtext.res_paths(gamedata)
    with tempfile.TemporaryDirectory() as tmp:
        rwtext.extract_quiet(rwtext.pristine(p), tmp)
        ex = os.path.join(tmp, "data", "exceldata")
        events = rwtext.lua_rows(os.path.join(ex, "activity", "cbannerandentrance.lua"), "bannerpicid", "pictureID")
        images = rwtext.lua_rows(os.path.join(ex, "ui", "cimagepath.lua"), "assetName", "assetBundle")
    # en_ui — английские картинки (их и показывает игра), ui — общие, надписи китайские
    archives = [Archive(os.path.join(gamedata, "main", w, "resources", f)) for f in ("en_ui.nekodata", "ui.nekodata") for w in ("res", "base")]
    archives.append(Archive(apk_ui(xapk, cache)))
    os.makedirs(outdir, exist_ok=True)

    saved = {}

    def save(pic):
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
        for o in UnityPy.load(raw).objects:
            if o.type.name in ("Sprite", "Texture2D"):
                d = o.read()
                if d.m_Name.lower() == img["assetName"].lower():
                    im = d.image.convert("RGBA")
                    saved[pic] = im.size
                    im.thumbnail((720, 720))
                    im.save(os.path.join(outdir, f"{pic}.webp"), quality=86)
                    break
        return saved[pic]

    index, missing = {}, []
    for eid, row in sorted(events.items()):
        pic = next((n for n in (row.get("bannerpicid"), row.get("pictureID")) if n and int(n) > 0 and save(n)), None)
        if pic:
            index[eid] = int(pic)
        else:
            missing.append((eid, row))
    json.dump(index, open(os.path.join(outdir, "index.json"), "w"), indent=0)
    print(json.dumps({"ok": True, "events": len(index), "pictures": sum(1 for v in saved.values() if v), "sizes": sorted({v for v in saved.values() if v}), "missing": missing}, ensure_ascii=True))


if __name__ == "__main__":
    main(*sys.argv[1:4])
