"""Падение Phrygia на 2-13 (клип MapDead, персонаж char_011).

В последнем обновлении игры (март 2023) из картинок персонажа пропали кадры char_011_88 и char_011_89, и в клипе падения
на их месте пусто: лягушка на 0,7 секунды исчезает. В исходном комплекте игры (main.apk внутри XAPK) оба кадра есть.
Скрипт возвращает их: 88 — точная копия 90 (он в обновлении есть), 89 — отдельной маленькой картинкой (атлас не меняется).

  python rwanim.py test    GAMEDATA XAPK OUT_DIR   собрать в OUT_DIR, игру не трогать
  python rwanim.py apply   GAMEDATA XAPK ADB       собрать res/resources/characters.nekodata и отправить в эмулятор
  python rwanim.py restore GAMEDATA ADB            вернуть оригинал (characters.nekodata.orig)
"""
import contextlib, copy, io, json, os, shutil, struct, subprocess, sys, tempfile, zipfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import nekotool  # noqa: E402

DEVICE = "/sdcard/Android/data/com.YoStarEN.RevivedWitch/files/gamedata/main/res/"
KEY = "resources/characters.nekodata"
SPRITES, ANIMS = "char_011.sprites.assetbundle", "char_011.animations.assetbundle"
S87, S88, S89, S90 = -1961296522428075054, 2424197268561768617, 3031200851641261786, -6230818949064701946
ATLAS, CLIP = 7646884392971597971, 6254125703491192654
TEX89 = 3031200851641261787   # новая картинка с кадром 89
PAD = 2


def quiet(f, *a):
    with contextlib.redirect_stdout(io.StringIO()):
        return f(*a)


def load(data):
    import UnityPy
    env = UnityPy.load(data)
    return env, {o.path_id: o for o in env.objects}


def add(objs, src, path_id, tree):
    """новый объект того же типа, что src"""
    if path_id in objs:
        raise RuntimeError(f"объект {path_id} уже есть")
    o = copy.copy(src)
    o.path_id = path_id
    af = src.assets_file
    af.objects[path_id] = o
    o.save_typetree(tree)
    objs[path_id] = o
    items = sorted(af.objects.items())   # Unity ищет объекты по порядку номеров
    af.objects.clear()
    af.objects.update(items)


def patch_sprites(new, old):
    env, n = load(new)
    _, o = load(old)
    if S89 in n:
        raise RuntimeError("кадры уже на месте")
    # 88 = 90
    t = n[S90].read_typetree()
    t["m_Name"] = "char_011_88"
    t["m_RenderDataKey"] = o[S88].read_typetree()["m_RenderDataKey"]
    add(n, n[S90], S88, t)
    # 89 — вырезаем из старого атласа
    s = o[S89].read_typetree()
    r = s["m_Rect"]
    x, y, w, h = (int(r[k]) for k in ("x", "y", "width", "height"))
    ot = o[ATLAS].read()
    raw, OW = ot.get_image_data(), ot.m_Width
    W, H = 64, 64
    px = bytearray(W * H * 2)
    for j in range(h):
        a = ((y + j) * OW + x) * 2
        b = ((PAD + j) * W + PAD) * 2
        px[b:b + w * 2] = raw[a:a + w * 2]
    tex = n[ATLAS].read_typetree()
    if tex["m_TextureFormat"] != 13 or o[ATLAS].read_typetree()["m_TextureFormat"] != 13:
        raise RuntimeError("неожиданный формат атласа")
    tex.update(m_Name="char_011_89", m_Width=W, m_Height=H, m_CompleteImageSize=len(px))
    tex["m_StreamData"] = {"offset": 0, "size": 0, "path": ""}
    tex["image data"] = bytes(px)
    add(n, n[ATLAS], TEX89, tex)
    dx, dy = PAD - x, PAD - y
    s["m_Rect"].update(x=float(PAD), y=float(PAD))
    rd = s["m_RD"]
    rd["texture"] = {"m_FileID": 0, "m_PathID": TEX89}
    rd["textureRect"]["x"] += dx
    rd["textureRect"]["y"] += dy
    rd["uvTransform"]["y"] += dx
    rd["uvTransform"]["w"] += dy
    add(n, n[S90], S89, s)
    # список содержимого бандла
    ab = n[1].read_typetree()
    c, p = ab["m_Container"], ab["m_PreloadTable"]
    i90 = next(i for i, (k, v) in enumerate(c) if v["asset"]["m_PathID"] == S90)
    key, v90 = c[i90]
    at, size = v90["preloadIndex"], v90["preloadSize"]
    block = p[at:at + size] + [{"m_FileID": 0, "m_PathID": i} for i in (S88, S89, TEX89)]
    start = len(p)
    p.extend(block)
    for k, v in c:
        if k == key and v["preloadIndex"] == at and v["preloadSize"] == size:
            v.update(preloadIndex=start, preloadSize=len(block))
    for i in (S89, S88):
        c.insert(i90 + 1, (key, {"preloadIndex": start, "preloadSize": len(block), "asset": {"m_FileID": 0, "m_PathID": i}}))
    n[1].save_typetree(ab)
    return env.file.save()


def patch_anims(new):
    env, n = load(new)
    t = n[CLIP].read_typetree()
    m = t["m_ClipBindingConstant"]["pptrCurveMapping"]
    if [x["m_PathID"] for x in m[1:5]] != [S87, 0, 0, S90]:
        raise RuntimeError("клип MapDead не такой, как ожидалось")
    f = m[1]["m_FileID"]
    m[2], m[3] = {"m_FileID": f, "m_PathID": S88}, {"m_FileID": f, "m_PathID": S89}
    n[CLIP].save_typetree(t)
    ab = next(o for o in env.objects if o.type.name == "AssetBundle")
    d = ab.read_typetree()
    p = d["m_PreloadTable"]
    v = next(v for k, v in d["m_Container"] if v["asset"]["m_PathID"] == CLIP)
    block = p[v["preloadIndex"]:v["preloadIndex"] + v["preloadSize"]] + [{"m_FileID": f, "m_PathID": i} for i in (S88, S89)]
    v.update(preloadIndex=len(p), preloadSize=len(block))
    p.extend(block)
    ab.save_typetree(d)
    return env.file.save()


def paths(gamedata):
    r = os.path.join(gamedata, "main", "res")
    n = os.path.join(r, "resources", "characters.nekodata")
    return n, n + ".orig", os.path.join(r, "files.meta")


def build(gamedata, xapk, tmp):
    neko, orig, _ = paths(gamedata)
    src, old = os.path.join(tmp, "new"), os.path.join(tmp, "old")
    quiet(nekotool.extract, orig if os.path.exists(orig) else neko, src)
    with zipfile.ZipFile(xapk) as z, z.open("main.apk") as f, zipfile.ZipFile(f) as a:
        with a.open("assets/gamedata/main/resources/characters.nekodata") as s, open(os.path.join(tmp, "old.nekodata"), "wb") as d:
            shutil.copyfileobj(s, d)
    quiet(nekotool.extract, os.path.join(tmp, "old.nekodata"), old)
    rd = lambda d, n: open(os.path.join(d, n), "rb").read()
    sp, an = patch_sprites(rd(src, SPRITES), rd(old, SPRITES)), patch_anims(rd(src, ANIMS))
    open(os.path.join(src, SPRITES), "wb").write(sp)
    open(os.path.join(src, ANIMS), "wb").write(an)
    out = os.path.join(tmp, "characters.nekodata")
    quiet(nekotool.create, src, out)
    return out


def install(gamedata, adb):
    neko, _, meta = paths(gamedata)
    m = json.load(open(meta, encoding="utf-8-sig"))
    m["files"][KEY] = {**m["files"].get(KEY, {}), **nekotool.checksums(open(neko, "rb").read())}
    json.dump(m, open(meta, "w", encoding="utf-8"), separators=(",", ":"))
    for f, to in ((neko, DEVICE + "resources/"), (meta, DEVICE)):
        r = subprocess.run([adb, "push", f, to], capture_output=True, text=True)
        if r.returncode:
            raise RuntimeError(r.stderr.strip() or r.stdout.strip())


if __name__ == "__main__":
    cmd, gd, *a = sys.argv[1:]
    neko, orig, _ = paths(gd)
    if cmd == "restore":
        shutil.copy2(orig, neko)
        install(gd, a[0])
    else:
        with tempfile.TemporaryDirectory() as tmp:
            out = build(gd, a[0], tmp)
            if cmd == "test":
                os.makedirs(a[1], exist_ok=True)
                shutil.copy2(out, a[1])
            elif cmd == "apply":
                if not os.path.exists(orig):
                    shutil.copy2(neko, orig)
                shutil.copy2(out, neko)
                install(gd, a[1])
    print(json.dumps({"ok": True, "cmd": cmd}))
