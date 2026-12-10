"""Приводит уже готовый перевод к словарю docs/ru-glossary.md (точечные замены)."""
import json, os, re, sys
sys.stdout.reconfigure(encoding="utf-8")
TR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "SLeepRW-Public", "settings", "translation")
REPL = [
    (r"Параллельный хронотроп", "Параллельное Хронопространство"),
    (r"[Рр]азлом(е|а|у|ом)? хрон(?:отропа|отопа)", lambda m: "Хроноразлом" + (m.group(1) or "")),
    (r"хрон(?:отропа|отопа)", "Хронопространства"),
    (r"Мир снов", "Мир грёз"), (r"мир снов", "Мир грёз"), (r"мира снов", "Мира грёз"),
    (r"иного мира", "Иного мира"),
    (r"Мастер, проснись", "Госпожа, проснись"),
    (r"Ирминсула", "Ирминсуля"),
    (r"^Комфорт$", "Уют"),
    (r"\$parameter2 ", "$parameter2$ "),
    (r"^ Функция", "Функция"),
]
n = 0
for f in os.listdir(TR):
    if not f.endswith(".json"):
        continue
    p = os.path.join(TR, f)
    d = json.load(open(p, encoding="utf-8"))
    for k, v in d.items():
        nv = v
        for a, b in REPL:
            nv = re.sub(a, b, nv)
        if nv != v:
            print(f, k, v[:60], "=>", nv[:60]); d[k] = nv; n += 1
    json.dump(d, open(p, "w", encoding="utf-8"), ensure_ascii=False, indent=0)
print("исправлено", n)
