"""Иерархия макета окна (prefab) из пакетов ресурсов клиента — чтобы сверить пути GetChild в lua.

  python -I -X utf8 layout_tree.py GAMEDATA BUNDLE [PREFAB]
      BUNDLE — например layouts.activitychristmas; без PREFAB печатает список префабов пакета.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import UnityPy  # noqa: E402
from export_portraits import Archive  # noqa: E402


def load(gamedata, bundle):
    names = [bundle, bundle + ".assetbundle", "ui/" + bundle]
    cache = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "settings", "cache", "apk_ui.nekodata")
    paths = [os.path.join(gamedata, "main", w, "resources", f) for w in ("res", "base") for f in ("en_ui.nekodata", "ui.nekodata")] + [cache]
    for p in paths:
        if not os.path.exists(p):
            continue
        a = Archive(p)
        for n in names:
            raw = a.read(n)
            if raw:
                return UnityPy.load(raw), p
    raise SystemExit("нет пакета " + bundle)


def main(gamedata, bundle, prefab=None):
    env, src = load(gamedata, bundle)
    gos = {}
    trs = {}
    for o in env.objects:
        if o.type.name == "Transform" or o.type.name == "RectTransform":
            trs[o.path_id] = o.read()
    def name_of(t):
        return t.m_GameObject.read().m_Name
    roots = [t for t in trs.values() if not t.m_Father or t.m_Father.path_id == 0]
    if not prefab:
        print(src)
        for r in roots:
            print(name_of(r))
        return
    root = next((r for r in roots if name_of(r) == prefab), None)
    if not root:
        raise SystemExit("нет префаба " + prefab)
    def walk(t, path):
        go = t.m_GameObject.read()
        comps = []
        for c in go.m_Component:
            ptr = c.component if hasattr(c, "component") else c
            try:
                comps.append(ptr.type.name if ptr.type.name != "MonoBehaviour" else "MB")
            except Exception:
                pass
        print(path + "  [" + ",".join(x for x in comps if x not in ("RectTransform", "Transform")) + "]")
        for ch in t.m_Children:
            ct = ch.read()
            walk(ct, (path + "/" if path else "") + name_of(ct))
    walk(root, "")


if __name__ == "__main__":
    main(*sys.argv[1:4])
