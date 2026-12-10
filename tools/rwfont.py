"""Русские буквы в шрифтах игры.

Часть текста в игре (например, текст писем и многие подписи) рисуется TextMeshPro-шрифтом fzzzhArt —
это готовая картинка-атлас с ~2700 китайскими и латинскими символами, кириллицы в ней нет (вместо букв квадратики).
Скрипт дорисовывает в атлас русские буквы из того же семейства шрифта (fzzzh), увеличивая картинку вниз-вверх,
так что старые символы остаются на своих местах.

  python rwfont.py apply   GAMEDATA ADB     дорисовать, собрать res/resources/ui.nekodata и отправить в эмулятор
  python rwfont.py english GAMEDATA ADB     кириллица в шрифтах, но подписи окон английские (перевод снят)
  python rwfont.py restore GAMEDATA ADB     вернуть оригинальный ui.nekodata (и en_ui.nekodata)

apply заодно переводит подписи в префабах, если есть SLeepRW-Public/settings/translation/uiprefab.json:
languageassets.assetbundle в ui.nekodata и зашитый текст английских окон в en_ui.nekodata
(оригинал — en_ui.nekodata.orig); restore снимает и их.
  python rwfont.py test    FONTS.assetbundle OUT_DIR   только пропатчить бандл и нарисовать пример (без игры)

Оригинал сохраняется как ui.nekodata.orig. Последняя строка вывода — JSON с итогом.
"""
import contextlib
import io
import json
import os
import shutil
import subprocess
import sys
import tempfile

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import nekotool  # noqa: E402

DEVICE_RES = "/sdcard/Android/data/com.YoStarEN.RevivedWitch/files/gamedata/main/res/"
BUNDLE = "fonts.assetbundle"
META_KEY = "resources/ui.nekodata"
TMP_FONTS = ["fzzzhArt", "fontenArt"]  # TMP-шрифты (fontenArt — его английская версия игры ставит вместо fzzzhArt)
SOURCE_FONT = "fzzzh"             # обычный шрифт того же семейства, где кириллица есть
CHARS = [0x401] + list(range(0x410, 0x450)) + [0x451, 0x2116]   # Ё А..я ё №


# ---------- отрисовка SDF как у TextMeshPro ----------
class GlyphMaker:
    """Рисует кириллицу из source-шрифта под TMP-шрифт: высота заглавных и ширина подгоняются под его латиницу (H)."""

    def __init__(self, ttf_bytes, point_size, padding, gradient_scale, target_h=None):
        from fontTools.ttLib import TTFont
        from PIL import ImageFont
        self.ttf = ttf_bytes
        self.tt = TTFont(io.BytesIO(ttf_bytes))
        self.cmap = self.tt.getBestCmap()
        self.gs = self.tt.getGlyphSet()
        self.upm = self.tt["head"].unitsPerEm
        self.pt = point_size
        self.pad = padding
        self.gscale = gradient_scale
        self.ss = 8 if point_size < 100 else 2          # сглаживание: крупным шрифтам хватает меньшего
        k = point_size / self.upm
        hx0, hy0, hx1, hy1 = self._bounds(0x41D)         # кириллическая Н в source-шрифте
        if target_h:                                     # латинская H в TMP-шрифте: (ширина, высота)
            tw, th = target_h
        else:
            lx0, ly0, lx1, ly1 = self._bounds(0x48)
            tw, th = (lx1 - lx0) * k, (ly1 - ly0) * k
        self.sy = th / ((hy1 - hy0) * k)                 # по высоте заглавных
        self.sx = min(1.0, (tw / th) / ((hx1 - hx0) / (hy1 - hy0)))  # сжать, если латиница уже
        self.sx = max(self.sx, 0.6)
        self.side = th * 0.055                           # отступы слева/справа
        self.pil = ImageFont.truetype(io.BytesIO(ttf_bytes), round(point_size * self.ss * self.sy))
        self.sy = self.pil.size / (point_size * self.ss)  # точно как отрисует Pillow

    def _bounds(self, cp):
        from fontTools.pens.boundsPen import BoundsPen
        bp = BoundsPen(self.gs)
        self.gs[self.cmap[cp]].draw(bp)
        return bp.bounds

    def has(self, cp):
        return cp in self.cmap

    def glyph_id(self, cp):
        return self.tt.getGlyphID(self.cmap[cp])

    def make(self, cp):
        """-> metrics (как в TMP), размер прямоугольника и SDF-картинка (строки снизу вверх, с полями padding)."""
        from PIL import Image, ImageDraw
        from scipy.ndimage import distance_transform_edt
        SSn, sx, sy = self.ss, self.sx, self.sy
        k = self.pt / self.upm
        bx0, by0, bx1, by1 = self._bounds(cp)
        x0, x1, y0, y1 = bx0 * k * sy * sx, bx1 * k * sy * sx, by0 * k * sy, by1 * k * sy
        q = lambda v: round(v * 64) / 64  # FreeType 26.6
        w = x1 - x0
        metrics = {"m_Width": q(w), "m_Height": q(y1 - y0), "m_HorizontalBearingX": q(self.side),
                   "m_HorizontalBearingY": q(y1), "m_HorizontalAdvance": q(w + 2 * self.side)}
        if cp == 0x2116:  # № — обычный знак, без сжатия отступов
            metrics["m_HorizontalBearingX"] = q(x0)
            metrics["m_HorizontalAdvance"] = q(self.gs[self.cmap[cp]].width * k * sy * sx)
        px0, px1, py0, py1 = int(np.floor(x0)), int(np.ceil(x1)), int(np.floor(y0)), int(np.ceil(y1))
        W, H, p = px1 - px0, py1 - py0, self.pad
        cw, chh = (W + 2 * p) * SSn, (H + 2 * p) * SSn
        # рисуем без сжатия по ширине (холст шире в 1/sx), потом сжимаем
        img = Image.new("L", (int(np.ceil(cw / sx)), chh), 0)
        ImageDraw.Draw(img).text(((p - px0) * SSn / sx, (p + py1) * SSn), chr(cp), font=self.pil, fill=255, anchor="ls")
        if sx != 1.0:
            img = img.resize((cw, chh), Image.LANCZOS)
        a = np.array(img)[:, :cw] > 127
        dist = (distance_transform_edt(~a) - distance_transform_edt(a)) / SSn
        ys = ((np.arange(H + 2 * p) + 0.5) * SSn).astype(int)
        xs = ((np.arange(W + 2 * p) + 0.5) * SSn).astype(int)
        d = dist[ys[:, None], xs[None, :]]
        sdf = np.clip(127.5 - d * 255.0 / (2 * self.gscale), 0, 255).astype(np.uint8)
        return metrics, W, H, sdf[::-1]  # в текстуре Unity строка 0 — низ


# ---------- правка бандла ----------
def patch_bundle(data: bytes):
    import UnityPy
    env = UnityPy.load(data)
    objs = {o.path_id: o for o in env.objects}
    fonts = {}
    for o in env.objects:
        if o.type.name == "Font":
            f = o.read()
            fonts[f.m_Name] = bytes(f.m_FontData or b"")
    if SOURCE_FONT not in fonts:
        raise RuntimeError(f"в бандле нет шрифта {SOURCE_FONT}")
    report = {}
    for o in env.objects:
        if o.type.name != "MonoBehaviour":
            continue
        try:
            t = o.read_typetree()
        except Exception:  # noqa: BLE001
            continue
        if "m_FaceInfo" not in t or t.get("m_Name") not in TMP_FONTS:
            continue
        have = {c["m_Unicode"] for c in t["m_CharacterTable"]}
        if all(cp in have for cp in CHARS if cp != 0x2116):
            report[t["m_Name"]] = "уже есть"
            continue
        if len(t["m_AtlasTextures"]) != 1:
            raise RuntimeError(f"{t['m_Name']}: атлас из нескольких картинок не поддерживается")
        tex_obj = objs[t["m_AtlasTextures"][0]["m_PathID"]]
        tex = tex_obj.read()
        AW, AH = t["m_AtlasWidth"], t["m_AtlasHeight"]
        if (tex.m_Width, tex.m_Height) != (AW, AH) or len(bytes(tex.image_data)) != AW * AH:
            raise RuntimeError(f"{t['m_Name']}: неожиданный формат атласа")
        mat = objs[t["material"]["m_PathID"]].read_typetree()
        floats = dict(mat["m_SavedProperties"]["m_Floats"])
        pad = t["m_AtlasPadding"]
        gl = {x["m_Index"]: x for x in t["m_GlyphTable"]}
        hm = next((gl[c["m_GlyphIndex"]]["m_Metrics"] for c in t["m_CharacterTable"] if c["m_Unicode"] == 0x48), None)
        maker = GlyphMaker(fonts[SOURCE_FONT], t["m_FaceInfo"]["m_PointSize"], pad, floats.get("_GradientScale", pad + 1),
                           (hm["m_Width"], hm["m_Height"]) if hm else None)
        used_idx = {g["m_Index"] for g in t["m_GlyphTable"]}
        new = []
        for cp in CHARS:
            if cp in have or not maker.has(cp):
                continue
            gid = maker.glyph_id(cp)
            if gid in used_idx:
                gid = max(used_idx) + 1
            used_idx.add(gid)
            new.append((cp, gid) + maker.make(cp))
        # раскладка новых символов полками (высокие первыми) в новую область: над атласом или справа от него
        new.sort(key=lambda g: -g[4])

        def shelf(x_start, y_start, x_end):
            x, y, row_h, out = x_start, y_start, 0, []
            for cp, gid, m, W, H, sdf in new:
                if x + W + pad > x_end:
                    x, y, row_h = x_start, y + row_h + 2 * pad, 0
                out.append((cp, gid, m, x, y, W, H, sdf))
                x += W + 2 * pad
                row_h = max(row_h, H)
            return out, y + row_h + pad

        up = lambda v: (v + 63) // 64 * 64
        placed, top = shelf(pad, AH + pad, AW)
        NW, NH = AW, up(top)
        if NH > 4096:  # не влезает сверху — расширяем вправо
            placed, top = shelf(AW + pad, pad, 2 * AW)
            NW, NH = 2 * AW, AH
            if top > AH or NW > 4096:
                raise RuntimeError(f"{t['m_Name']}: новые символы не помещаются в атлас 4096")
        atlas = np.zeros((NH, NW), np.uint8)
        atlas[:AH, :AW] = np.frombuffer(bytes(tex.image_data), np.uint8).reshape(AH, AW)
        for cp, gid, m, gx, gy, W, H, sdf in placed:
            atlas[gy - pad: gy + H + pad, gx - pad: gx + W + pad] = sdf
            rect = {"m_X": gx, "m_Y": gy, "m_Width": W, "m_Height": H}
            t["m_GlyphTable"].append({"m_Index": gid, "m_Metrics": m, "m_GlyphRect": rect, "m_Scale": 1.0, "m_AtlasIndex": 0})
            t["m_CharacterTable"].append({"m_ElementType": 1, "m_Unicode": cp, "m_GlyphIndex": gid, "m_Scale": 1.0})
            t["m_UsedGlyphRects"].append(dict(rect))
        t["m_AtlasWidth"], t["m_AtlasHeight"] = NW, NH
        if isinstance(t.get("m_CreationSettings"), dict):
            t["m_CreationSettings"]["atlasWidth"] = NW
            t["m_CreationSettings"]["atlasHeight"] = NH
        o.save_typetree(t)
        # картинка атласа
        tex.m_Width, tex.m_Height = NW, NH
        tex.image_data = atlas.tobytes()
        if hasattr(tex, "m_CompleteImageSize"):
            tex.m_CompleteImageSize = NW * NH
        tex.save()
        # материалы с этим атласом знают его высоту
        for mo in env.objects:
            if mo.type.name != "Material":
                continue
            mt = mo.read_typetree()
            texs = dict(mt["m_SavedProperties"]["m_TexEnvs"])
            main = texs.get("_MainTex", {}).get("m_Texture", {})
            if main.get("m_PathID") == tex_obj.path_id and main.get("m_FileID", 0) == 0:
                size = {"_TextureHeight": float(NH), "_TextureWidth": float(NW)}
                mt["m_SavedProperties"]["m_Floats"] = [[k, size.get(k, v)] for k, v in mt["m_SavedProperties"]["m_Floats"]]
                mo.save_typetree(mt)
        report[t["m_Name"]] = f"добавлено символов: {len(placed)}, атлас {AW}x{AH} -> {NW}x{NH}"
    return env.file.save(), report


# ---------- подписи в префабах ----------
# Надписи на кнопках и окнах (меню, настройки, двор…) берутся не из lua-таблиц, а из languageassets.assetbundle:
# объект LanguageAsset_en хранит три параллельных списка — id, текст и путь к элементу UI.
# Перевод: settings/translation/uiprefab.json вида {"английский текст": "перевод"};
# ключ "@путь/к/элементу" задаёт перевод только для этого элемента (важнее перевода по тексту).
LANG_BUNDLE = "languageassets.assetbundle"
LANG_ASSET = "LanguageAsset_en"
UI_TR_FILE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "SLeepRW-Public", "settings", "translation", "uiprefab.json")


def patch_language(data: bytes, tr: dict):
    import UnityPy
    env = UnityPy.load(data)
    changed = 0
    for o in env.objects:
        if o.type.name != "MonoBehaviour":
            continue
        t = o.read_typetree()
        if t.get("m_Name") != LANG_ASSET:
            continue
        texts = t["ContentDicTextList"]
        for i, (s, ui_path) in enumerate(zip(texts, t["ContentDicPathList"])):
            r = tr.get("@" + ui_path, tr.get(s))  # "@путь/к/элементу" — перевод для одного места (узкие кнопки)
            if isinstance(r, str) and r.strip() and r != s:
                texts[i] = r
                changed += 1
        o.save_typetree(t)
    return env.file.save(), changed


# ---------- пример текста (для проверки без игры) ----------
def preview(bundle: bytes, text: str, out_png: str, font=TMP_FONTS[0]):
    import UnityPy
    from PIL import Image
    env = UnityPy.load(bundle)
    objs = {o.path_id: o for o in env.objects}
    t = next(o.read_typetree() for o in env.objects if o.type.name == "MonoBehaviour" and o.read_typetree().get("m_Name") == font and "m_FaceInfo" in o.read_typetree())
    tex = objs[t["m_AtlasTextures"][0]["m_PathID"]].read()
    a = np.frombuffer(bytes(tex.image_data), np.uint8).reshape(t["m_AtlasHeight"], t["m_AtlasWidth"])
    g = {x["m_Index"]: x for x in t["m_GlyphTable"]}
    cm = {c["m_Unicode"]: c["m_GlyphIndex"] for c in t["m_CharacterTable"]}
    face = t["m_FaceInfo"]
    lines = text.split("\n")
    lh = int(face["m_LineHeight"]) + 2
    width = int(max(sum(g[cm[ord(c)]]["m_Metrics"]["m_HorizontalAdvance"] if ord(c) in cm else lh / 2 for c in ln) for ln in lines)) + 20
    canvas = np.zeros((lh * len(lines) + 10, width), np.float32)
    for li, line in enumerate(lines):
        pen, base = 5.0, 5 + li * lh + face["m_AscentLine"]
        for ch in line:
            if ord(ch) not in cm:
                pen += lh / 2
                continue
            gl = g[cm[ord(ch)]]
            r, m = gl["m_GlyphRect"], gl["m_Metrics"]
            crop = a[r["m_Y"]: r["m_Y"] + r["m_Height"], r["m_X"]: r["m_X"] + r["m_Width"]][::-1].astype(np.float32)
            cov = np.clip((crop - 127.5) / 255.0 * 2 * 6 + 0.5, 0, 1)  # SDF -> покрытие (на крупном шрифте края резкие — для проверки достаточно)
            top, left = int(round(base - m["m_HorizontalBearingY"])), int(round(pen + m["m_HorizontalBearingX"]))
            h, w = cov.shape
            if 0 <= top and top + h <= canvas.shape[0] and left + w <= canvas.shape[1]:
                canvas[top: top + h, left: left + w] = np.maximum(canvas[top: top + h, left: left + w], cov)
            pen += m["m_HorizontalAdvance"]
    im = Image.fromarray((255 - canvas * 255).astype(np.uint8))
    if lh > 60:
        im = im.resize((int(im.width * 45 / lh), int(im.height * 45 / lh)), Image.LANCZOS)
    im.save(out_png)


# ---------- игра ----------
# Шрифты есть и в обновлении (res), и в базовом пакете (base) — правим оба, у каждого свой files.meta.
PARTS = ["res", "base"]


def paths(gamedata, part, name="ui.nekodata"):
    root = os.path.join(gamedata, "main", part)
    return {"part": part, "key": "resources/" + name, "neko": os.path.join(root, "resources", name),
            "orig": os.path.join(root, "resources", name + ".orig"), "meta": os.path.join(root, "files.meta")}


def set_meta(p):
    meta = json.load(open(p["meta"], "r", encoding="utf-8-sig"))
    key = p["key"]
    meta["files"][key] = {**meta["files"].get(key, {}), **nekotool.checksums(open(p["neko"], "rb").read())}
    with open(p["meta"], "w", encoding="utf-8") as f:
        json.dump(meta, f, separators=(",", ":"))


def push(adb, p):
    remote = DEVICE_RES.replace("/main/res/", "/main/" + p["part"] + "/")
    for local, dest in [(p["neko"], remote + "resources/"), (p["meta"], remote)]:
        r = subprocess.run([adb, "push", local, dest], capture_output=True, text=True)
        if r.returncode != 0:
            raise RuntimeError(f"adb push {os.path.basename(local)}: {r.stderr.strip() or r.stdout.strip()}")


def has_bundle(neko):
    data = open(neko, "rb").read()
    return any(e["name"] == BUNDLE for e in nekotool.read_meta(data))


# Английские версии окон (en_ui.nekodata, layouts.*) — текст в них зашит прямо в префаб (m_text / m_Text),
# и для английского клиента игра берёт их вместо общих окон из ui.nekodata.
EN_UI = "en_ui.nekodata"


def tr_lookup(tr, s):
    r = tr.get(s)
    if r is None and s.strip() != s:
        r = tr.get(s.strip())
        if isinstance(r, str):
            r = s[:len(s) - len(s.lstrip())] + r.strip() + s[len(s.rstrip()):]
    return r if isinstance(r, str) and r.strip() and r != s else None


def patch_layout(data: bytes, tr: dict):
    import UnityPy
    env = UnityPy.load(data)
    # путь элемента в окне ("Окно/Панель/Кнопка/Text") — для переводов "@путь" под узкие места
    go_name, go_tf, tf_father, tf_go = {}, {}, {}, {}
    for o in env.objects:
        if o.type.name == "GameObject":
            t = o.read_typetree()
            go_name[o.path_id] = t["m_Name"]
        elif o.type.name in ("Transform", "RectTransform"):
            t = o.read_typetree()
            tf_father[o.path_id] = t["m_Father"]["m_PathID"]
            tf_go[t["m_GameObject"]["m_PathID"]] = o.path_id
            go_tf[o.path_id] = t["m_GameObject"]["m_PathID"]

    def ui_path(go):
        names, tf = [], tf_go.get(go)
        while tf:
            names.append(go_name.get(go_tf.get(tf), ""))
            tf = tf_father.get(tf)
        return "/".join(reversed(names))

    has_paths = any(x.startswith("@") for x in tr)
    changed = 0
    for o in env.objects:
        if o.type.name != "MonoBehaviour":
            continue
        try:
            t = o.read_typetree()
        except Exception:  # noqa: BLE001 — объекты без описания типа пропускаем
            continue
        hit = False
        for k in ("m_text", "m_Text"):
            v = t.get(k)
            if not isinstance(v, str):
                continue
            r = tr.get("@" + ui_path(t["m_GameObject"]["m_PathID"])) if has_paths else None
            r = r if isinstance(r, str) and r.strip() else tr_lookup(tr, v)
            if r is not None:
                t[k] = r
                hit = True
        if hit:
            o.save_typetree(t)
            changed += 1
    return (env.file.save() if changed else data), changed


def apply_en_ui(gamedata, adb, tr):
    report = {}
    for part in PARTS:
        p = paths(gamedata, part, EN_UI)
        if not os.path.exists(p["neko"]):
            continue
        if not os.path.exists(p["orig"]):
            shutil.copy2(p["neko"], p["orig"])
        with tempfile.TemporaryDirectory() as tmp:
            src = os.path.join(tmp, "en_ui")
            with contextlib.redirect_stdout(io.StringIO()):
                nekotool.extract(p["orig"], src)
            n = 0
            for name in sorted(os.listdir(src)):
                if not (name.startswith("layouts.") and name.endswith(".assetbundle")):
                    continue
                fb = os.path.join(src, name)
                data, c = patch_layout(open(fb, "rb").read(), tr)
                if c:
                    open(fb, "wb").write(data)
                    n += c
            out = os.path.join(tmp, EN_UI)
            with contextlib.redirect_stdout(io.StringIO()):
                nekotool.create(src, out)
            shutil.copy2(out, p["neko"])
        set_meta(p)
        push(adb, p)
        report[part] = n
    return report


def cmd_apply(gamedata, adb, texts=True):
    """texts=False — только кириллица в шрифтах, подписи английские (так стоит, пока перевод не применён)."""
    report = {}
    tr = json.load(open(UI_TR_FILE, "r", encoding="utf-8")) if texts and os.path.exists(UI_TR_FILE) else {}
    for part in PARTS:
        p = paths(gamedata, part)
        if not os.path.exists(p["neko"]) or not has_bundle(p["orig"] if os.path.exists(p["orig"]) else p["neko"]):
            continue
        if not os.path.exists(p["orig"]):
            shutil.copy2(p["neko"], p["orig"])
        with tempfile.TemporaryDirectory() as tmp:
            src = os.path.join(tmp, "ui")
            with contextlib.redirect_stdout(io.StringIO()):
                nekotool.extract(p["orig"], src)
            fb = os.path.join(src, BUNDLE)
            data, rep = patch_bundle(open(fb, "rb").read())
            open(fb, "wb").write(data)
            lb = os.path.join(src, LANG_BUNDLE)
            if os.path.exists(lb) and tr:
                ldata, n = patch_language(open(lb, "rb").read(), tr)
                open(lb, "wb").write(ldata)
                rep = {**rep, "ui_texts": n}
            out = os.path.join(tmp, "ui.nekodata")
            with contextlib.redirect_stdout(io.StringIO()):
                nekotool.create(src, out)
            shutil.copy2(out, p["neko"])
        set_meta(p)
        push(adb, p)
        report[part] = rep
    en_ui = apply_en_ui(gamedata, adb, tr) if tr else restore_en_ui(gamedata, adb)
    print(json.dumps({"ok": True, "fonts": report, "en_ui_texts": en_ui}, ensure_ascii=False))


def restore_en_ui(gamedata, adb):
    # английские окна без перевода — оригинальный пакет
    for part in PARTS:
        p = paths(gamedata, part, EN_UI)
        if os.path.exists(p["orig"]):
            shutil.copy2(p["orig"], p["neko"])
            set_meta(p)
            push(adb, p)
    return {}


def cmd_restore(gamedata, adb):
    for part in PARTS:
        for name in ("ui.nekodata", EN_UI):
            p = paths(gamedata, part, name)
            if os.path.exists(p["orig"]):
                shutil.copy2(p["orig"], p["neko"])
                set_meta(p)
                push(adb, p)
    print(json.dumps({"ok": True}))


def cmd_test(bundle_path, outdir):
    os.makedirs(outdir, exist_ok=True)
    data, report = patch_bundle(open(bundle_path, "rb").read())
    out = os.path.join(outdir, BUNDLE)
    open(out, "wb").write(data)
    text = "Подарок к выходным! Съешь же ещё этих мягких\nфранцузских булок, да выпей чаю. ЁЖИК № 5\nThe quick brown fox HELLO Hello"
    for f in TMP_FONTS:
        preview(data, text, os.path.join(outdir, f"preview_{f}.png"), f)
    print(json.dumps({"ok": True, "fonts": report, "out": out}, ensure_ascii=False))


if __name__ == "__main__":
    try:
        cmd = sys.argv[1]
        if cmd == "apply":
            cmd_apply(sys.argv[2], sys.argv[3])
        elif cmd == "english":
            cmd_apply(sys.argv[2], sys.argv[3], texts=False)
        elif cmd == "restore":
            cmd_restore(sys.argv[2], sys.argv[3])
        elif cmd == "test":
            cmd_test(sys.argv[2], sys.argv[3])
        else:
            print(__doc__)
            sys.exit(1)
    except Exception as e:  # noqa: BLE001
        print(json.dumps({"ok": False, "error": f"{type(e).__name__}: {e}"}, ensure_ascii=False))
        sys.exit(1)
