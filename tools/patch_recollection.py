"""Stage the Recollection Summon update using the EN 78200 ui.nekodata and resources manifest.

Usage: python tools/patch_recollection.py GAMEDATA SOURCE_UI SOURCE_MANIFEST OUTPUT
OUTPUT receives main/res-relative files. Apply the set together after backing up
main/res; run the tool separately for installations with different Lua patches.
"""

import argparse
import copy
import json
import re
import shutil
import tempfile
from pathlib import Path

import UnityPy

import nekotool
import rwtext


WEAPONS = (95082, 95093, 95116)
ICONS = {f"imagesets.exclusiveequip.charequip{i}.assetbundle" for i in ("074", "075")}
POOL_TABLE = Path("data/exceldata/item/cequipcardpooldetails.lua")
POOL_ROW = re.compile(rb"^([ \t]*\[(\d+)\] = \{[^\r\n]*?\bEquip = \{)([^}]*)(\})", re.M)


def weapon_groups():
    data_file = Path(__file__).resolve().parents[1] / "src/data/common/Gacha/weapondata.json"
    pools = json.loads(data_file.read_bytes())["pools"]
    return {p["show"][1 if len(p["show"]) >= 5 else 0] for p in pools if p["show"]}


def update_lua(folder):
    table = Path(folder) / POOL_TABLE
    groups = weapon_groups()
    seen = set()

    def update_row(match):
        group = int(match[2])
        if group not in groups:
            return match[0]
        seen.add(group)
        items = set(map(int, re.findall(rb"\d+", match[3])))
        extras = b", ".join(str(item).encode() for item in WEAPONS if item not in items)
        if not extras:
            return match[0]
        separator = b", " if match[3].strip() else b""
        return match[1] + match[3] + separator + extras + match[4]

    updated = POOL_ROW.sub(update_row, table.read_bytes())
    if seen != groups:
        raise ValueError(f"Missing Recollection groups in Lua: {sorted(groups - seen)}")
    table.write_bytes(updated)
    return len(seen)


def load_manifest(path):
    env = UnityPy.load(str(path))
    obj = next(o for o in env.objects if o.type.name == "AssetBundleManifest")
    return env, obj, obj.read_typetree()


def update_manifest(current, donor_path, target):
    env, manifest, tree = load_manifest(current)
    _, _, donor = load_manifest(donor_path)
    ids = {path: ident for ident, path in tree["AssetBundleNames"]}
    donor_names = dict(donor["AssetBundleNames"])
    donor_ids = {path: ident for ident, path in donor_names.items()}
    donor_info = dict(donor["AssetBundleInfos"])
    for icon in sorted(ICONS):
        path = "ui/" + icon
        if path in ids:
            continue
        new_id = max(ids.values()) + 1
        entry = copy.deepcopy(donor_info[donor_ids[path]])
        entry["AssetBundleDependencies"] = [
            ids[donor_names[ident]] for ident in entry["AssetBundleDependencies"]
        ]
        ids[path] = new_id
        tree["AssetBundleNames"].append((new_id, path))
        tree["AssetBundleInfos"].append((new_id, entry))
    manifest.save_typetree(tree)
    target.write_bytes(env.file.save(packer="lz4"))


def stage_patch(gamedata, source_ui, source_manifest, output):
    res = gamedata / "main/res"
    output = output.resolve()
    if output.is_relative_to(gamedata.resolve()):
        raise ValueError("Choose a staging folder outside GAMEDATA")
    icons = nekotool.read_files(source_ui, ICONS)
    if icons.keys() != ICONS:
        raise ValueError(f"Missing icon bundles: {sorted(ICONS - icons.keys())}")

    output.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=output) as temp:
        game = Path(temp)
        staged = game / "main/res"
        resources = staged / "resources"
        resources.mkdir(parents=True)
        for name in ("luacode.nekodata", "files.meta"):
            shutil.copyfile(res / name, staged / name)

        lua = rwtext.res_paths(str(game))
        rwtext.repack(lua, lua["neko"], update_lua)
        update_manifest(res / "resources/resources", source_manifest, resources / "resources")
        unpack = game / "ui"
        rwtext.extract_quiet(res / "resources/ui.nekodata", unpack)
        for name, payload in icons.items():
            (unpack / name).write_bytes(payload)
        nekotool.create(unpack, resources / "ui.nekodata")
        if nekotool.read_files(resources / "ui.nekodata", ICONS) != icons:
            raise ValueError("The staged icons failed validation")

        meta_path = staged / "files.meta"
        meta = json.loads(meta_path.read_bytes())
        for path in resources.iterdir():
            entry = "resources/" + path.name
            meta["files"][entry].update(nekotool.checksums(path.read_bytes()))
        meta_path.write_text(json.dumps(meta, separators=(",", ":")), encoding="utf-8")
        shutil.copytree(staged, output, dirs_exist_ok=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("gamedata", type=Path)
    parser.add_argument("source_ui", type=Path)
    parser.add_argument("source_manifest", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    stage_patch(args.gamedata, args.source_ui, args.source_manifest, args.output)
