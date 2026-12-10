"""Данные призыва оружия из клиента (EN 0.2.2) -> SLeepRW-Public/src/data/common/Gacha/weapondata.json

  python export_weapon_data.py GAMEDATA OUT.json

pools:   [{id, up (id уникального оружия), show: [id групп из cequipcardpooldetails]}]
details: {id группы: [id предметов]}
unique:  {id уникального оружия: id персонажа}
"""
import json
import os
import re
import sys
import tempfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import rwtext  # noqa: E402


def ints(s):
    return [int(x) for x in re.findall(r"-?\d+", s or "")]


def main(gamedata, out):
    with tempfile.TemporaryDirectory() as tmp:
        # база + обновление поверх (как в игре)
        rwtext.extract_quiet(os.path.join(gamedata, "main", "base", "luacode.nekodata"), tmp)
        rwtext.extract_quiet(rwtext.pristine(rwtext.res_paths(gamedata)), tmp)
        ex = os.path.join(tmp, "data", "exceldata", "item")
        pools_txt = open(os.path.join(ex, "ccardpool.lua"), encoding="utf-8").read()
        show_txt = open(os.path.join(ex, "cequipcardpool.lua"), encoding="utf-8").read()
        det_txt = open(os.path.join(ex, "cequipcardpooldetails.lua"), encoding="utf-8").read()
        uniq = rwtext.lua_rows(os.path.join(ex, "cuniqueequipitem.lua"), "roleid")

    show = {int(a): ints(b) for a, b in re.findall(r"\[(\d+)\] = \{id = \d+, EquipShow = \{([^}]*)\}", show_txt)}
    details = {int(a): ints(b) for a, b in re.findall(r"\[(\d+)\] = \{id = \d+,[^\n]*?Equip = \{([^}]*)\}", det_txt)}
    pools = []
    for m in re.finditer(r"^\s*\[(\d+)\] = \{(.*)\},?\s*$", pools_txt, re.M):
        pid, body = int(m.group(1)), m.group(2)
        if not re.search(r"\bcardpooltype = 2\b", body):
            continue
        up = re.search(r"\broleshow = (\d+)", body)
        t = re.search(r"\btimeText = \[=\[(.*?)\]=\]", body)
        pools.append({"id": pid, "up": int(up.group(1)) if up else 0, "show": show.get(pid, []), "time": t.group(1) if t else ""})
    data = {
        "pools": pools,
        "details": {str(k): v for k, v in details.items()},
        "unique": {str(k): v.get("roleid", 0) for k, v in uniq.items()},
    }
    json.dump(data, open(out, "w", encoding="utf-8"), ensure_ascii=False)
    print(json.dumps({"ok": True, "pools": len(pools), "details": len(details), "unique": len(uniq)}))


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
