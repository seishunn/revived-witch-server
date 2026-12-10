"""Портреты персонажей для веб-панели.

  python export_portraits.py GAMEDATA XAPK OUTDIR

Берёт таблицы из res/luacode.nekodata (персонаж -> облик -> картинка), ищет картинку в ui.nekodata
(сначала обновление res, потом base, потом main.apk внутри XAPK) и сохраняет OUTDIR/role_<id>.png.
Нужна библиотека UnityPy (pip install UnityPy).
"""
import io
import json
import os
import re
import shutil
import sys
import tempfile
import zipfile

import lz4.block
import UnityPy

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import nekotool  # noqa: E402
import rwtext  # noqa: E402


class Archive:
    def __init__(self, path):
        self.path = path
        self.data = open(path, "rb").read()
        self.entries = {e["name"]: e for e in nekotool.read_meta(self.data)}

    def read(self, name):
        e = self.entries.get(name)
        if not e:
            return None
        off = e["offset"]
        pos = e["blocks"] + [(e["csize"], e["size"])]
        out = bytearray()
        for (d1, i1), (d2, i2) in zip(pos, pos[1:]):
            out += lz4.block.decompress(self.data[off + d1: off + d2], uncompressed_size=i2 - i1)
        return bytes(out)


def apk_ui(xapk, cache):
    """ui.nekodata из main.apk внутри XAPK (распаковывается один раз)."""
    target = os.path.join(cache, "apk_ui.nekodata")
    if os.path.exists(target):
        return target
    os.makedirs(cache, exist_ok=True)
    with zipfile.ZipFile(xapk) as z, tempfile.TemporaryDirectory() as tmp:
        apk = os.path.join(tmp, "main.apk")
        with z.open("main.apk") as f, open(apk, "wb") as o:
            shutil.copyfileobj(f, o)
        with zipfile.ZipFile(apk) as m, m.open("assets/gamedata/main/resources/ui.nekodata") as f, open(target, "wb") as o:
            shutil.copyfileobj(f, o)
    return target


def main(gamedata, xapk, outdir):
    cache = os.path.join(os.path.dirname(os.path.abspath(outdir)), "..", "..", "settings", "cache")
    cache = os.path.normpath(cache)
    p = rwtext.res_paths(gamedata)
    with tempfile.TemporaryDirectory() as tmp:
        rwtext.extract_quiet(rwtext.pristine(p), tmp)
        ex = os.path.join(tmp, "data", "exceldata")
        roles = rwtext.lua_rows(os.path.join(ex, "role", "roleconfig.lua"), "rarity")
        roleskin_text = open(os.path.join(ex, "role", "croleskin.lua"), encoding="utf-8").read()
        first_skin = {int(a): int(b) for a, b in re.findall(r"\[(\d+)\] = \{id = \d+, skinID = \{(\d+)", roleskin_text)}
        skins = rwtext.lua_rows(os.path.join(ex, "role", "cskin.lua"), "shapeID")
        shapes = rwtext.lua_rows(os.path.join(ex, "npc", "cnpcshape.lua"), "headID", "littleHeadID", "prefabName")
        images = rwtext.lua_rows(os.path.join(ex, "ui", "cimagepath.lua"), "assetName", "assetBundle")

    archives = [Archive(os.path.join(gamedata, "main", w, "resources", "ui.nekodata")) for w in ("res", "base")]
    archives.append(Archive(apk_ui(xapk, cache)))

    os.makedirs(outdir, exist_ok=True)
    done, missing = [], []
    for rid in sorted(roles):
        # кандидаты: картинки головы по всем обликам персонажа, затем по имени модели (char_024 -> hp_024)
        cands = []
        m = re.search(r"\[%d\] = \{id = \d+, skinID = \{([^}]*)\}" % rid, roleskin_text)
        for sk in (m.group(1).split(",") if m else []):
            sh = shapes.get(skins.get(int(sk), {}).get("shapeID"), {})
            for k in ("headID", "littleHeadID"):
                img = images.get(sh.get(k), {})
                if img.get("assetName"):
                    cands.append((img["assetBundle"].split("/", 1)[-1], img["assetName"]))
            pm = re.match(r"char_(\d+)", sh.get("prefabName", "") or "")
            if pm:
                cands.append((f"imagesets.headphotos.hp_{pm.group(1)}.assetbundle", f"hp_{pm.group(1)}"))
        cands.append((f"imagesets.headphotos.hp_{rid:03d}.assetbundle", f"hp_{rid:03d}"))
        raw = name = None
        for bundle, nm in cands:
            raw = next((b for b in (a.read(bundle) for a in archives) if b), None)
            if raw:
                name = nm
                break
        if not raw:
            missing.append(rid)
            continue
        env = UnityPy.load(raw)
        sprite = next((o.read() for o in env.objects if o.type.name == "Sprite" and o.read().m_Name == name), None)
        if sprite is None:
            sprite = next((o.read() for o in env.objects if o.type.name in ("Sprite", "Texture2D")), None)
        if sprite is None:
            missing.append(rid)
            continue
        im = sprite.image.convert("RGBA")
        im.thumbnail((128, 128))
        im.save(os.path.join(outdir, f"role_{rid}.png"), optimize=True)
        done.append(rid)
    print(json.dumps({"ok": True, "saved": len(done), "missing": missing}))


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2], sys.argv[3])
