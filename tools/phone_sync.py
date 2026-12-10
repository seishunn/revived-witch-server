"""Данные игры на телефон по USB (кнопка «Залить на телефон» в панели сервера).

Почему не через проводник: на Android 11+ файлы, скопированные проводником Windows, принадлежат системной службе
передачи файлов, и игра не может открыть собственную папку — чёрный экран. Файлы, залитые через adb, принадлежат
службе отладки, а она может открыть их всем: папки 777, файлы 666 — так игра их читает и пишет.

  python phone_sync.py devices <adb>
      → {"ok": true, "devices": [{"serial", "model", "emulator", "state", "game"}]}
  python phone_sync.py sync <gamedata> <adb> <serial> <manifest.json>
      строки {"progress": {...}} по ходу, последняя строка — итог {"ok": ...}

Заливается только изменившееся: что и какого размера/времени уже залито на этот телефон, помнит manifest.json;
файл, которого на телефоне нет или он другого размера, заливается заново. Копии *.bak / *.orig не заливаются.
"""
import json
import os
import subprocess
import sys

PKG = "com.YoStarEN.RevivedWitch"
FILES = f"/sdcard/Android/data/{PKG}/files"
SKIP_EXT = (".bak", ".orig")


def out(obj):
    print(json.dumps(obj, ensure_ascii=False), flush=True)


def decode(b):
    # adb на Windows пишет свои ошибки в кодировке консоли (cp866), остальное — UTF-8
    for enc in ("utf-8", "cp866"):
        try:
            return b.decode(enc)
        except UnicodeDecodeError:
            pass
    return b.decode("utf-8", errors="replace")


def run(adb, *args, timeout=60):
    r = subprocess.run([adb, *args], capture_output=True, timeout=timeout)
    return r.returncode, decode(r.stdout or b"") + decode(r.stderr or b"")


def is_old(rel):
    return any(part.startswith(".old_") for part in rel.split("/"))


def unlock_dirs(adb, serial, root):
    """Папки, которые игра создала сама при первом запуске (main, main/base …), закрыты для записи всем, кроме неё:
    adb не может создать в них подпапки. Удалить их нельзя (внутри пустые закрытые подпапки), перенести в другую
    папку — тоже, а переименовать на месте можно: такая папка становится .old_<имя>_<n> рядом с собой, и заливка
    создаёт папку заново уже со своими правами. Игре лишние .old_* не мешают."""
    _, text = run(adb, "-s", serial, "shell",
                  f"cd '{root}' 2>/dev/null && find . -mindepth 1 -type d | while read d; do [ -w \"$d\" ] || echo \"LOCKED|$d\"; done")
    locked = sorted(l.split("|", 1)[1][2:] for l in text.splitlines() if l.startswith("LOCKED|./"))
    locked = [d for d in locked if not is_old(d)]
    top = [d for d in locked if not any(d.startswith(p + "/") for p in locked if p != d)]
    moved = []
    for d in top:
        parent, name = os.path.split(d)
        dst = (parent + "/" if parent else "") + f".old_{name}_{os.getpid()}_{len(moved)}"
        c, t = run(adb, "-s", serial, "shell", f"cd '{root}' && mv '{d}' '{dst}'")
        if c != 0:
            raise RuntimeError(f"папка {d} закрыта игрой и не переименовывается: {t.strip()[-200:]}")
        moved.append(d)
    return moved


def is_emulator(serial):
    return serial.startswith("emulator-") or serial.startswith("127.0.0.1:") or serial.startswith("localhost:")


def devices(adb):
    code, text = run(adb, "devices", "-l")
    if code != 0:
        return {"ok": False, "error": "adb не запустился: " + text.strip()[-300:]}
    res = []
    for line in text.splitlines()[1:]:
        parts = line.split()
        if len(parts) < 2 or parts[0].startswith("*"):
            continue
        serial, state = parts[0], parts[1]
        model = next((p.split(":", 1)[1] for p in parts[2:] if p.startswith("model:")), "")
        d = {"serial": serial, "state": state, "model": model.replace("_", " "), "emulator": is_emulator(serial), "game": False}
        if state == "device":
            _, pm = run(adb, "-s", serial, "shell", "pm", "path", PKG, timeout=20)
            d["game"] = "package:" in pm
        res.append(d)
    return {"ok": True, "devices": res}


def local_files(root):
    files = {}
    for dirpath, _, names in os.walk(root):
        for n in names:
            if n.endswith(SKIP_EXT) or ".before-" in n:
                continue
            p = os.path.join(dirpath, n)
            rel = os.path.relpath(p, root).replace("\\", "/")
            st = os.stat(p)
            files[rel] = (st.st_size, int(st.st_mtime))
    return files


def remote_sizes(adb, serial, root):
    code, text = run(adb, "-s", serial, "shell", f"find '{root}' -type f -exec stat -c '%s|%n' {{}} + 2>/dev/null", timeout=120)
    sizes = {}
    for line in text.splitlines():
        if "|" not in line:
            continue
        size, name = line.split("|", 1)
        if name.startswith(root + "/") and size.isdigit():
            sizes[name[len(root) + 1:]] = int(size)
    return sizes


def sync(gamedata, adb, serial, manifest_path):
    gamedata = os.path.abspath(gamedata)
    if not os.path.isdir(gamedata):
        return {"ok": False, "error": f"нет папки с данными игры на ПК: {gamedata}"}
    info = next((d for d in devices(adb).get("devices", []) if d["serial"] == serial), None)
    if not info or info["state"] != "device":
        st = info["state"] if info else "не подключён"
        hint = " — разрешите на телефоне отладку для этого компьютера" if st == "unauthorized" else ""
        return {"ok": False, "error": f"телефон {serial}: {st}{hint}"}
    if info["emulator"]:
        return {"ok": False, "error": "это эмулятор, а не телефон"}
    if not info["game"]:
        return {"ok": False, "error": "на телефоне не установлена игра (com.YoStarEN.RevivedWitch)"}
    code, text = run(adb, "-s", serial, "shell", f"ls -d '{FILES}'")
    if code != 0:
        return {"ok": False, "error": "у игры на телефоне ещё нет своей папки — запустите игру один раз, дождитесь экрана загрузки и закройте её"}

    run(adb, "-s", serial, "shell", "am", "force-stop", PKG)

    try:
        manifest = json.load(open(manifest_path, encoding="utf-8"))
    except Exception:
        manifest = {}
    # если на телефоне игру переустановили, папка gamedata новая — старой записи верить нельзя
    remote_root = f"{FILES}/gamedata"
    run(adb, "-s", serial, "shell", f"mkdir -p '{remote_root}'")
    moved = unlock_dirs(adb, serial, remote_root)
    remote = remote_sizes(adb, serial, remote_root)
    remote = {k: v for k, v in remote.items() if not is_old(k)}
    if not remote:
        manifest = {}

    local = local_files(gamedata)
    todo = []
    for rel, (size, mtime) in sorted(local.items()):
        if remote.get(rel) != size or manifest.get(rel) != [size, mtime]:
            todo.append(rel)
    total = sum(local[r][0] for r in todo)
    done_bytes = 0
    out({"progress": {"files": len(todo), "done": 0, "bytes": total, "doneBytes": 0, "file": ""}})

    # каталог order (покупки SDK) — только если его нет: игра пишет туда сама
    order_local = os.path.join(os.path.dirname(gamedata), "order")
    pushed_order = False
    if os.path.isdir(order_local):
        c, _ = run(adb, "-s", serial, "shell", f"ls -d '{FILES}/order'")
        if c != 0:
            c, t = run(adb, "-s", serial, "push", order_local, FILES + "/", timeout=120)
            pushed_order = c == 0

    errors = []
    for i, rel in enumerate(todo):
        dst = f"{remote_root}/{rel}"
        out({"progress": {"files": len(todo), "done": i, "bytes": total, "doneBytes": done_bytes, "file": rel}})
        d = os.path.dirname(dst)
        run(adb, "-s", serial, "shell", f"mkdir -p '{d}'; rm -f '{dst}'")
        size = local[rel][0]
        code, text = run(adb, "-s", serial, "push", os.path.join(gamedata, rel), dst, timeout=max(120, size // (2 * 1024 * 1024)))
        if code != 0:
            errors.append(f"{rel}: {text.strip()[-200:]}")
            if len(errors) >= 5:
                break
            continue
        manifest[rel] = [size, local[rel][1]]
        done_bytes += size
        if i % 20 == 0:
            json.dump(manifest, open(manifest_path, "w", encoding="utf-8"))

    # права: игра не хозяин этих файлов — открываем их всем (свою папку files игра и так открывает)
    targets = f"'{remote_root}'" + (f" '{FILES}/order'" if pushed_order else "")
    run(adb, "-s", serial, "shell",
        f"find {targets} -type d -exec chmod 777 {{}} + 2>/dev/null; find {targets} -type f -exec chmod 666 {{}} + 2>/dev/null; true",
        timeout=300)
    json.dump(manifest, open(manifest_path, "w", encoding="utf-8"))
    out({"progress": {"files": len(todo), "done": len(todo), "bytes": total, "doneBytes": done_bytes, "file": ""}})

    if errors:
        return {"ok": False, "error": "не залилось: " + "; ".join(errors), "pushed": len(todo) - len(errors)}
    return {"ok": True, "pushed": len(todo), "bytes": done_bytes, "total": len(local), "model": info["model"], "serial": serial, "unlocked": moved}


def main():
    sys.stdout.reconfigure(encoding="utf-8")  # панель читает вывод как UTF-8 (по умолчанию в Windows — cp1251)
    try:
        if len(sys.argv) >= 3 and sys.argv[1] == "devices":
            out(devices(sys.argv[2]))
        elif len(sys.argv) >= 6 and sys.argv[1] == "sync":
            out(sync(sys.argv[2], sys.argv[3], sys.argv[4], sys.argv[5]))
        else:
            out({"ok": False, "error": "использование: phone_sync.py devices <adb> | sync <gamedata> <adb> <serial> <manifest>"})
    except Exception as e:
        out({"ok": False, "error": f"{type(e).__name__}: {e}"})


if __name__ == "__main__":
    main()
