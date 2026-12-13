"""Тексты игры и справочники для веб-панели.

  python rwtext.py export  GAMEDATA OUTDIR
      Распаковывает оригинальный res/luacode.nekodata и пишет в OUTDIR:
        texts/<таблица>.json  — английские тексты {id: текст}
        catalog.json          — предметы, куклы, баннеры с английскими названиями

  python rwtext.py apply   GAMEDATA TRANSLATIONS_DIR ADB
      Берёт оригинальные тексты, подставляет перевод (TRANSLATIONS_DIR/<таблица>.json),
      собирает res/luacode.nekodata заново, правит res/files.meta и копирует оба файла в эмулятор.
      Заодно кладёт в пакет исправления кода игры из tools/clientfix (см. apply_clientfix).

  python rwtext.py overlay GAMEDATA ADB ФАЙЛ.lua…
      Кладёт в стоящий сейчас пакет только названные файлы из tools/clientfix (перевод и остальное не меняется).

  python rwtext.py visual  GAMEDATA ADB on|off
      Визуальные дополнения из tools/clientvisual (тыквы Хэллоуина в лобби): on — кладёт их в стоящий пакет,
      off — возвращает эти файлы из оригинального пакета. Перевод и tools/clientfix не меняются.

  python rwtext.py restore GAMEDATA ADB
      Возвращает оригинальный пакет (без перевода) на ПК и в эмулятор — с недостающими английскими текстами
      из tools/clienttext и правками мирового чата и магазина нарядов.

  python rwtext.py clienttext GAMEDATA [ADB]
      Кладёт в стоящий сейчас пакет недостающие английские тексты из tools/clienttext (только пустые строки —
      перевод и остальное не меняется); с ADB — копирует пакет и в эмулятор.

Недостающие тексты (tools/clienttext/<таблица>.json, {id: текст}): события, которые в английской версии не шли
(Qixi), — строки в клиенте пустые. Они подставляются только в пустые строки и в apply идут до перевода.

Оригинал при первом применении сохраняется как luacode.nekodata.orig (files.meta.orig).
Последняя строка вывода — JSON с итогом (его читает сервер).
"""
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import nekotool  # noqa: E402

DEVICE_RES = "/sdcard/Android/data/com.YoStarEN.RevivedWitch/files/gamedata/main/res/"
WORD_DIR = "data/exceldata/word"
ROW = re.compile(r"(\[(\d+)\] = \{id = \d+, text = \[=\[)(.*?)(\]=\]\})", re.S)


def res_paths(gamedata):
    res = os.path.join(gamedata, "main", "res")
    return {
        "neko": os.path.join(res, "luacode.nekodata"),
        "neko_orig": os.path.join(res, "luacode.nekodata.orig"),
        "meta": os.path.join(res, "files.meta"),
        "meta_orig": os.path.join(res, "files.meta.orig"),
    }


def pristine(p):
    return p["neko_orig"] if os.path.exists(p["neko_orig"]) else p["neko"]


def extract_quiet(neko, out):
    import contextlib
    import io
    with contextlib.redirect_stdout(io.StringIO()):
        nekotool.extract(neko, out)


def read_rows(path):
    text = open(path, "r", encoding="utf-8").read()
    return {int(m.group(2)): m.group(3) for m in ROW.finditer(text)}


def lua_rows(path, *fields):
    """Строки вида [id] = {id = .., field = ..} -> {id: {field: value}} (только нужные поля)."""
    out = {}
    text = open(path, "r", encoding="utf-8").read()
    for line in re.finditer(r"^\s*\[(\d+)\] = \{(.*)\},?\s*$", text, re.M):
        row = {}
        body = line.group(2)
        for f in fields:
            m = re.search(r"\b" + f + r" = (\[=\[(.*?)\]=\]|-?[\d.]+)", body)
            if m:
                row[f] = m.group(2) if m.group(2) is not None else (float(m.group(1)) if "." in m.group(1) else int(m.group(1)))
        out[int(line.group(1))] = row
    return out


def cmd_export(gamedata, outdir):
    p = res_paths(gamedata)
    with tempfile.TemporaryDirectory() as tmp:
        extract_quiet(pristine(p), tmp)
        word = os.path.join(tmp, *WORD_DIR.split("/"))
        texts_dir = os.path.join(outdir, "texts")
        os.makedirs(texts_dir, exist_ok=True)
        alltext = {}
        tables = []
        for name in sorted(os.listdir(word)):
            if not name.endswith("_en.lua"):
                continue
            rows = read_rows(os.path.join(word, name))
            table = name[:-4]
            for tid, v in client_texts().get(table, {}).items():
                if tid in rows and not rows[tid].strip():
                    rows[tid] = v
            json.dump({str(k): v for k, v in rows.items()}, open(os.path.join(texts_dir, table + ".json"), "w", encoding="utf-8"), ensure_ascii=False)
            alltext.update(rows)
            tables.append({"name": table, "count": len(rows)})

        ex = os.path.join(tmp, "data", "exceldata")
        en = lambda tid, fallback="": alltext.get(tid, fallback) if tid else fallback  # noqa: E731

        items = {}
        for k, r in lua_rows(os.path.join(ex, "item", "citemattr.lua"), "name", "nameTextID", "itemtypeid", "pinJi").items():
            items[k] = {"name": en(r.get("nameTextID"), r.get("name", "")), "type": r.get("itemtypeid", 0), "rank": r.get("pinJi", 0)}
        roles = {}
        for k, r in lua_rows(os.path.join(ex, "role", "roleconfig.lua"), "name", "nameTextID", "titleTextID", "rarity").items():
            roles[k] = {"name": en(r.get("nameTextID"), r.get("name", "")), "title": en(r.get("titleTextID")), "rarity": r.get("rarity", 0)}
        pools = {}
        for k, r in lua_rows(os.path.join(ex, "item", "ccardpool.lua"), "poolName", "poolNameTextID", "cardpooltype", "roleshow", "timeText").items():
            if r.get("cardpooltype") != 1:
                continue
            pools[k] = {"name": en(r.get("poolNameTextID"), r.get("poolName", "")), "up": r.get("roleshow", 0), "time": r.get("timeText", "")}

        json.dump({"items": items, "roles": roles, "pools": pools, "tables": tables},
                  open(os.path.join(outdir, "catalog.json"), "w", encoding="utf-8"), ensure_ascii=False)
    print(json.dumps({"ok": True, "tables": len(tables), "items": len(items), "roles": len(roles), "pools": len(pools)}))


def adb_push(adb, files):
    for local in files:
        r = subprocess.run([adb, "push", local, DEVICE_RES], capture_output=True, text=True)
        if r.returncode != 0:
            raise RuntimeError(f"adb push {os.path.basename(local)}: {r.stderr.strip() or r.stdout.strip()}")


def update_outer_meta(p, neko_path):
    # правим только свою запись: в files.meta есть и другие пакеты (например, шрифты от rwfont.py)
    meta = json.load(open(p["meta"], "r", encoding="utf-8-sig"))
    meta["files"]["luacode.nekodata"] = {**meta["files"].get("luacode.nekodata", {}), **nekotool.checksums(open(neko_path, "rb").read())}
    with open(p["meta"], "w", encoding="utf-8") as f:
        json.dump(meta, f, separators=(",", ":"))


def backup(p):
    if not os.path.exists(p["neko_orig"]):
        shutil.copy2(p["neko"], p["neko_orig"])
    if not os.path.exists(p["meta_orig"]):
        shutil.copy2(p["meta"], p["meta_orig"])


def lua_safe(s):
    return str(s).replace("]=]", "] =]")


CLIENTTEXT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "clienttext")


def client_texts():
    """Недостающие английские тексты: {таблица: {id: текст}}."""
    out = {}
    if os.path.isdir(CLIENTTEXT):
        for n in sorted(os.listdir(CLIENTTEXT)):
            if n.endswith(".json"):
                tr = json.load(open(os.path.join(CLIENTTEXT, n), "r", encoding="utf-8"))
                out[n[:-5]] = {int(k): v for k, v in tr.items() if isinstance(v, str) and v.strip()}
    return out


def apply_clienttext(src):
    """Подставляет недостающие английские тексты в пустые строки таблиц распакованного пакета."""
    word = os.path.join(src, *WORD_DIR.split("/"))
    changed = 0
    for table, tr in client_texts().items():
        lua = os.path.join(word, table + ".lua")
        if not tr or not os.path.exists(lua):
            continue
        text = open(lua, "r", encoding="utf-8").read()

        def sub(m):
            nonlocal changed
            tid = int(m.group(2))
            if tid in tr and not m.group(3).strip():
                changed += 1
                return m.group(1) + lua_safe(tr[tid]) + m.group(4)
            return m.group(0)
        open(lua, "w", encoding="utf-8", newline="").write(ROW.sub(sub, text))
    return changed


CLIENTFIX = os.path.join(os.path.dirname(os.path.abspath(__file__)), "clientfix")
RESTORE_PATCHES = (
    "logic/protocolhandler/protocol/notify/sallunlockfunc.lua",
    "logic/protocolhandler/protocol/chat/schangesubchannel.lua",
    "data/exceldata/recharge/ccommoditclothes.lua",
    "logic/dialog/shop/fashionbuydialog.lua",
)


def apply_clientfix(src, rels=None):
    """Исправления ошибок в коде самой игры: tools/clientfix/<путь>.lua кладётся в пакет-патч
    и перекрывает одноимённый файл базового пакета."""
    if rels is None:
        rels = (os.path.relpath(os.path.join(root, name), CLIENTFIX)
                for root, _, names in os.walk(CLIENTFIX) for name in names)
    n = 0
    for rel in rels:
        dst = os.path.join(src, rel)
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        shutil.copy2(os.path.join(CLIENTFIX, rel), dst)
        n += 1
    return n


def cmd_apply(gamedata, trdir, adb):
    p = res_paths(gamedata)
    backup(p)
    changed = 0
    with tempfile.TemporaryDirectory() as tmp:
        src = os.path.join(tmp, "lua")
        extract_quiet(p["neko_orig"], src)
        word = os.path.join(src, *WORD_DIR.split("/"))
        names = [n for n in sorted(os.listdir(trdir)) if n.endswith(".json")] if os.path.isdir(trdir) else []
        # Часть таблиц (scene, guild, friend, gift) есть только в базовом пакете main/base: берём их оттуда
        # и кладём в пакет-патч res — он перекрывает базовый по пути файла (как clientfix).
        base_neko = os.path.join(gamedata, "main", "base", "luacode.nekodata")
        want = {WORD_DIR + "/" + n[:-5] + ".lua" for n in names if not os.path.exists(os.path.join(word, n[:-5] + ".lua"))}
        if want and os.path.exists(base_neko):
            for rel, buf in nekotool.read_files(base_neko, want).items():
                open(os.path.join(src, *rel.split("/")), "wb").write(buf)
        apply_clienttext(src)  # до перевода: перевод может их перекрыть
        for name in names:
            lua = os.path.join(word, name[:-5] + ".lua")
            if not os.path.exists(lua):
                continue
            tr = json.load(open(os.path.join(trdir, name), "r", encoding="utf-8"))
            tr = {int(k): v for k, v in tr.items() if isinstance(v, str) and v.strip()}
            if not tr:
                continue
            text = open(lua, "r", encoding="utf-8").read()

            def sub(m):
                nonlocal changed
                tid = int(m.group(2))
                if tid in tr:
                    changed += 1
                    return m.group(1) + lua_safe(tr[tid]) + m.group(4)
                return m.group(0)
            open(lua, "w", encoding="utf-8", newline="").write(ROW.sub(sub, text))
        changed += apply_clientfix(src)
        out = os.path.join(tmp, "luacode.nekodata")
        import contextlib
        import io
        with contextlib.redirect_stdout(io.StringIO()):
            nekotool.create(src, out)
        shutil.copy2(out, p["neko"])
    update_outer_meta(p, p["neko"])
    adb_push(adb, [p["neko"], p["meta"]])
    print(json.dumps({"ok": True, "changed": changed}))


def adb_replace(adb, files):
    # новый файл вместо старого, а не поверх: запущенная игра продолжает читать прежний
    for local in files:
        dst = DEVICE_RES + os.path.basename(local)
        for cmd in (["push", local, dst + ".new"], ["shell", f"mv '{dst}.new' '{dst}'"]):
            r = subprocess.run([adb, *cmd], capture_output=True, text=True)
            if r.returncode != 0:
                raise RuntimeError(f"adb {cmd[0]} {os.path.basename(local)}: {r.stderr.strip() or r.stdout.strip()}")


def cmd_overlay(gamedata, adb, rels):
    import contextlib
    import io
    p = res_paths(gamedata)
    backup(p)
    with tempfile.TemporaryDirectory() as tmp:
        src = os.path.join(tmp, "lua")
        extract_quiet(p["neko"], src)
        apply_clientfix(src, rels)
        out = os.path.join(tmp, "luacode.nekodata")
        with contextlib.redirect_stdout(io.StringIO()):
            nekotool.create(src, out)
        shutil.copy2(out, p["neko"])
    update_outer_meta(p, p["neko"])
    adb_replace(adb, [p["neko"], p["meta"]])
    print(json.dumps({"ok": True, "changed": len(rels)}))


CLIENTVISUAL = os.path.join(os.path.dirname(os.path.abspath(__file__)), "clientvisual")


def cmd_visual(gamedata, adb, state):
    import contextlib
    import io
    if state not in ("on", "off"):
        raise ValueError("ожидается on или off")
    rels = []
    for root, _, names in os.walk(CLIENTVISUAL):
        for name in names:
            rels.append(os.path.relpath(os.path.join(root, name), CLIENTVISUAL).replace(os.sep, "/"))
    p = res_paths(gamedata)
    backup(p)
    with tempfile.TemporaryDirectory() as tmp:
        src = os.path.join(tmp, "lua")
        extract_quiet(p["neko"], src)
        if state == "on":
            base = CLIENTVISUAL
        else:
            base = os.path.join(tmp, "orig")
            extract_quiet(p["neko_orig"], base)
        for rel in rels:
            dst = os.path.join(src, *rel.split("/"))
            org = os.path.join(base, *rel.split("/"))
            if os.path.exists(org):
                os.makedirs(os.path.dirname(dst), exist_ok=True)
                shutil.copy2(org, dst)
            elif os.path.exists(dst):
                os.remove(dst)  # файла не было в пакете-патче: тогда действует файл базового пакета игры
        out = os.path.join(tmp, "luacode.nekodata")
        with contextlib.redirect_stdout(io.StringIO()):
            nekotool.create(src, out)
        shutil.copy2(out, p["neko"])
    update_outer_meta(p, p["neko"])
    adb_replace(adb, [p["neko"], p["meta"]])
    print(json.dumps({"ok": True, "visual": state, "files": rels}))


def repack(p, src_neko, edit):
    """Распаковать пакет, поправить (edit(src) -> сколько изменено), собрать в p["neko"]."""
    import contextlib
    import io
    with tempfile.TemporaryDirectory() as tmp:
        src = os.path.join(tmp, "lua")
        extract_quiet(src_neko, src)
        n = edit(src)
        out = os.path.join(tmp, "luacode.nekodata")
        with contextlib.redirect_stdout(io.StringIO()):
            nekotool.create(src, out)
        shutil.copy2(out, p["neko"])
    update_outer_meta(p, p["neko"])
    return n


def cmd_clienttext(gamedata, adb=None):
    p = res_paths(gamedata)
    backup(p)
    n = repack(p, p["neko"], apply_clienttext)
    if adb:
        adb_replace(adb, [p["neko"], p["meta"]])
    print(json.dumps({"ok": True, "changed": n}))


def cmd_restore(gamedata, adb):
    p = res_paths(gamedata)
    if os.path.exists(p["neko_orig"]):
        shutil.copy2(p["neko_orig"], p["neko"])
    repack(p, p["neko"], lambda src: apply_clienttext(src) + apply_clientfix(src, RESTORE_PATCHES))
    adb_replace(adb, [p["neko"], p["meta"]])
    print(json.dumps({"ok": True}))


if __name__ == "__main__":
    try:
        cmd = sys.argv[1]
        if cmd == "export":
            cmd_export(sys.argv[2], sys.argv[3])
        elif cmd == "apply":
            cmd_apply(sys.argv[2], sys.argv[3], sys.argv[4])
        elif cmd == "overlay":
            cmd_overlay(sys.argv[2], sys.argv[3], sys.argv[4:])
        elif cmd == "visual":
            cmd_visual(sys.argv[2], sys.argv[3], sys.argv[4])
        elif cmd == "clienttext":
            cmd_clienttext(sys.argv[2], sys.argv[3] if len(sys.argv) > 3 else None)
        elif cmd == "restore":
            cmd_restore(sys.argv[2], sys.argv[3])
        else:
            print(__doc__)
            sys.exit(1)
    except Exception as e:  # noqa: BLE001
        print(json.dumps({"ok": False, "error": f"{type(e).__name__}: {e}"}, ensure_ascii=False))
        sys.exit(1)
