"""Помощник для перевода (работает с settings/translation и settings/cache/texts).

  python trhelp.py todo  TABLE [N] [SKIP]   непереведённые строки: id<TAB>текст (N штук, пропустив SKIP)
  python trhelp.py stats                    сколько переведено по таблицам
  python trhelp.py merge FILE.json          {"таблица": {id: перевод}} или {id: перевод} с ключом "_table"
  python trhelp.py check                    проверка меток ($parameter1$, <color>, $B$ ...) в переводе
  python trhelp.py grep  REGEX [ru|done]    поиск по английскому (done — только переведённые) или по переводу (ru)
"""
import json
import os
import re
import sys

BASE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "SLeepRW-Public", "settings")
EN = os.path.join(BASE, "cache", "texts")
TR = os.path.join(BASE, "translation")
TAG = re.compile(r"\$[A-Za-z0-9_]+\$|</?(?:color|size|b|i|u|sprite|material|quad)(?:=[^>]*)?>|\\n|%[sd]|\{\d+\}")


def load(d, t):
    p = os.path.join(d, t + ".json")
    return json.load(open(p, encoding="utf-8")) if os.path.exists(p) else {}


def save(t, data):
    p = os.path.join(TR, t + ".json")
    tmp = p + ".tmp"
    json.dump(data, open(tmp, "w", encoding="utf-8"), ensure_ascii=False, indent=0)
    os.replace(tmp, p)


def tables():
    return sorted(f[:-5] for f in os.listdir(EN) if f.endswith(".json"))


def full(t):
    return t if t.endswith("_en") else "cword" + t + "_en"


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    cmd = sys.argv[1]
    if cmd == "todo":
        t = full(sys.argv[2])
        n = int(sys.argv[3]) if len(sys.argv) > 3 else 100
        skip = int(sys.argv[4]) if len(sys.argv) > 4 else 0
        en, tr = load(EN, t), load(TR, t)
        rows = [(k, v) for k, v in en.items() if v.strip() and not str(tr.get(k, "")).strip()]
        print(f"# {t}: осталось {len(rows)}")
        for k, v in rows[skip:skip + n]:
            print(k + "\t" + v.replace("\n", "\\n"))
    elif cmd == "stats":
        for t in tables():
            en, tr = load(EN, t), load(TR, t)
            need = sum(1 for v in en.values() if v.strip())
            done = sum(1 for k, v in tr.items() if str(v).strip() and k in en)
            print(f"{t:28} {done:5}/{need:5}")
    elif cmd == "merge":
        data = json.load(open(sys.argv[2], encoding="utf-8"))
        if "_table" in data:
            data = {full(data.pop("_table")): data}
        for t, rows in data.items():
            t = full(t)
            en, tr = load(EN, t), load(TR, t)
            n = 0
            for k, v in rows.items():
                if k in en:
                    tr[k] = v
                    n += 1
                else:
                    print("нет такой строки:", t, k)
            save(t, tr)
            print(t, "+", n)
    elif cmd == "check":
        bad = 0
        for t in tables():
            en, tr = load(EN, t), load(TR, t)
            for k, v in tr.items():
                if not str(v).strip() or k not in en:
                    continue
                a, b = sorted(TAG.findall(en[k])), sorted(TAG.findall(v))
                if a != b:
                    bad += 1
                    print(f"{t} {k}\n  EN {a}\n  RU {b}\n  {en[k][:100]!r}\n  {v[:100]!r}")
        print("ошибок:", bad)
    elif cmd == "grep":
        rx = re.compile(sys.argv[2])
        ru = sys.argv[3] if len(sys.argv) > 3 else ""
        for t in tables():
            en, tr = load(EN, t), load(TR, t)
            for k, v in en.items():
                if (rx.search(str(tr.get(k, ""))) if ru == "ru" else rx.search(v) and (ru != "done" or str(tr.get(k, "")).strip())):
                    print(f"{t[5:-3]} {k}\t{en.get(k, '')[:90]!r}\t=> {str(tr.get(k, ''))[:90]!r}")
    else:
        print(__doc__)


if __name__ == "__main__":
    main()
