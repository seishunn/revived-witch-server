"""Перенаправляет клиент Revived Witch на свой сервер.

Использование:
  python patch_cfg.py ПУТЬ_К_ПАПКЕ_ДАННЫХ IP [ПОРТ]

ПУТЬ_К_ПАПКЕ_ДАННЫХ — папка com.YoStarEN.RevivedWitch (из архива данных для /Android/data/)
IP   — адрес ПК с сервером (например 192.168.0.240)
ПОРТ — порт SDK/HTTP-сервера, по умолчанию 5000

Скрипт:
 1. находит cfg.nekodata, делает резервную копию cfg.nekodata.bak
 2. распаковывает, меняет все ipServerDomain/ipServerPort в serverlist_*.json
 3. собирает обратно (внутренний files.meta пересчитывается)
 4. обновляет adler32/crc32/size для cfg.nekodata во внешних files.meta
"""
import json
import os
import shutil
import sys
import tempfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import nekotool  # noqa: E402


def patch_serverlists(cfgdir, url, port):
    changed = 0
    for name in sorted(os.listdir(cfgdir)):
        if not (name.startswith("serverlist") and name.endswith(".json")):
            continue
        path = os.path.join(cfgdir, name)
        text = open(path, "r", encoding="utf-8-sig").read()
        try:
            data = json.loads(text)
        except json.JSONDecodeError:
            print(f"  ! пропускаю {name}: не JSON")
            continue

        def walk(o):
            nonlocal changed
            if isinstance(o, dict):
                if "ipServerDomain" in o:
                    o["ipServerDomain"] = [url]
                    o["ipServerPort"] = [str(port)]
                    changed += 1
                for v in o.values():
                    walk(v)
            elif isinstance(o, list):
                for v in o:
                    walk(v)

        walk(data)
        with open(path, "w", encoding="utf-8") as f:
            json.dump(data, f, indent=4, ensure_ascii=False)
    return changed


# Старые адреса из пиратского пака китайца и официальные (мёртвые) — всё на свой сервер
OLD_HOSTS = [
    "http://72.18.215.247:1818",
    "http://rw-en-static.revivedwitch.global",
]


def replace_hosts_in_file(path, new_base):
    text = open(path, "r", encoding="utf-8-sig").read()
    new = text
    for h in OLD_HOSTS:
        new = new.replace(h, new_base)
    if new != text:
        with open(path, "w", encoding="utf-8") as f:
            f.write(new)
        return True
    return False


def main():
    if len(sys.argv) < 3:
        print(__doc__)
        sys.exit(1)
    root, ip = sys.argv[1], sys.argv[2]
    port = int(sys.argv[3]) if len(sys.argv) > 3 else 5000
    url = f"http://{ip}"

    targets = []
    for d, _, names in os.walk(root):
        for n in names:
            if n == "cfg.nekodata":
                targets.append(os.path.join(d, n))
    if not targets:
        print("cfg.nekodata не найден в", root)
        sys.exit(1)

    for neko in targets:
        print("Патчу", neko)
        bak = neko + ".bak"
        if not os.path.exists(bak):
            shutil.copy2(neko, bak)
        with tempfile.TemporaryDirectory() as tmp:
            src = os.path.join(tmp, "cfg")
            nekotool.extract(bak, src)
            n = patch_serverlists(src, url, port)
            print(f"  заменено адресов серверов: {n} -> {url}:{port}")
            for name in os.listdir(src):
                if name.endswith(".json") and replace_hosts_in_file(os.path.join(src, name), f"{url}:{port}"):
                    print(f"  адреса обновлений/объявлений заменены в {name}")
            nekotool.create(src, neko)
        new = nekotool.checksums(open(neko, "rb").read())

        # внешние files.meta, где упоминается cfg.nekodata
        for d, _, names in os.walk(root):
            if "files.meta" not in names:
                continue
            mp = os.path.join(d, "files.meta")
            try:
                meta = json.load(open(mp, "r", encoding="utf-8-sig"))
            except Exception:
                continue
            files = meta.get("files", {})
            for key in list(files):
                full = os.path.normpath(os.path.join(d, *key.split("/")))
                if os.path.normpath(neko) == full:
                    old = files[key]
                    files[key] = {**old, **new}
                    if not os.path.exists(mp + ".bak"):
                        shutil.copy2(mp, mp + ".bak")
                    with open(mp, "w", encoding="utf-8") as f:
                        json.dump(meta, f, separators=(",", ":"))
                    print(f"  обновлён {mp} [{key}]: {old} -> {files[key]}")

    # version.meta: откуда игра проверяет обновления (не входят в files.meta)
    for d, _, names in os.walk(root):
        if "version.meta" in names:
            vm = os.path.join(d, "version.meta")
            if not os.path.exists(vm + ".bak"):
                shutil.copy2(vm, vm + ".bak")
            shutil.copy2(vm + ".bak", vm)
            if replace_hosts_in_file(vm, f"{url}:{port}"):
                print(f"  обновлён {vm}")
    print("Готово.")


if __name__ == "__main__":
    main()
