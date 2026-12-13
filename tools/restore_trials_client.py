"""Restore Vedare subtitles and the Trials weapon links in an EN client data folder."""
import argparse
import json
import re
import shutil
import tempfile
from pathlib import Path

import nekotool
from rwtext import repack

workspace = Path(__file__).resolve().parent.parent

tables = ("data/exceldata/sound/csoundlines.lua", "data/exceldata/sound/csoundlineshandbook.lua")
words = "data/exceldata/word/cwordhandbook_en.lua"
dialog = "logic/dialog/character/newcharacterinfodialog.lua"
role_row = re.compile(rb"^ *\[6\] = \{[^\r\n]+", re.M)
number = re.compile(rb"(?<![A-Za-z0-9_])-?\d+(?![A-Za-z0-9_])")

role_config = "data/exceldata/role/roleconfig.lua"
item_words = "data/exceldata/word/cworditem"
server_roles = json.loads((workspace / "src/data/excel/role/roleconfig.json")
                          .read_text(encoding="utf-8"))["Data"]
client_weapons = json.loads((workspace / "src/data/common/Gacha/clientdata.json")
                            .read_text(encoding="utf-8"))["uniqueEquipment"]


def patch_equipment(root, donor_roles):
    path = root / role_config
    data = path.read_bytes()
    equipment = re.compile(rb"uniqueequipid = (\d+), uniqueequipidunlocktime = \[=\[(.*?)\]=\]")
    item_owners = (root / "data/exceldata/item/cuniqueequipitem.lua").read_bytes()
    restored = 0
    for role, item in ((6, 95006), (25, 95025), (55, 95055), (59, 95059), (65, 95065)):
        if not re.search(rb"^ *\[%d\] = [^\r\n]*?roleid = %d," % (item, role), item_owners, re.M):
            raise ValueError(f"Missing client equipment: {item}")
        row = re.search(rb"^ *\[%d\] = \{[^\r\n]+" % role, data, re.M)
        current = equipment.search(row[0])
        if current[1] == b"0":
            donor_row = re.search(rb"^ *\[%d\] = \{[^\r\n]+" % role, donor_roles, re.M)
            donor_unlock = equipment.search(donor_row[0])[2] if donor_row else b""
            unlock = donor_unlock or server_roles[str(role)]["uniqueequipidunlocktime"].encode()
            updated = equipment.sub(b"uniqueequipid = %d, uniqueequipidunlocktime = [=[%s]=]" % (item, unlock), row[0])
            data = data[:row.start()] + updated + data[row.end():]
            restored += 1
        elif int(current[1]) != item:
            raise ValueError(f"Different weapon for role {role}")
    path.write_bytes(data)

    en = root / (item_words + "_en.lua")
    zh = (root / (item_words + "_ch.lua")).read_bytes()
    data = en.read_bytes()
    attr = (root / "data/exceldata/item/citemattr.lua").read_bytes()
    text_ids = set()
    for weapon in client_weapons:
        item = weapon["itemId"]
        row = re.search(rb"^ *\[%d\] = \{[^\r\n]+" % item, attr, re.M)
        if not row:
            raise ValueError(f"Missing item {item}")
        text_ids.update(map(int, re.findall(rb"(?:name|destribe)TextID = (\d+)", row[0])))
    for text_id in sorted(text_ids):
        prefix = rb"(\[%d\] = \{id = %d, text = \[=\[)" % (text_id, text_id)
        if re.search(prefix + rb"\s*\]=\]", data):
            original = re.search(prefix + rb"(.*?)\]=\]", zh)
            if not original or not original[2].strip():
                raise ValueError(f"Missing original text {text_id}")
            data = re.sub(prefix + rb"\s*\]=\]", lambda m: m[1] + original[2] + b"]=]", data)
    en.write_bytes(data)
    return restored


def patch_dialog(data):
    start = data.index(b"function NewCharacterInfoDialog:SetVoiceAndLines2(")
    callbacks_end = data.index(b"function NewCharacterInfoDialog:OnLiHuiClicked(", start)
    scope = data[start:callbacks_end]
    marker = b"    self._dialogPanel:SetActive(true)"
    newline = b"\r\n" if b"\r\n" in scope else b"\n"
    guard = b"\n".join((
        b'    if type(self._linesText) ~= "string" or string.trim(self._linesText) == "" then',
        b"        self._dialogPanel:SetActive(false)",
        b"        if self._voiceId == 0 then self:SetVoiceIdNil(true) end",
        b"        return",
        b"    end",
    )).replace(b"\n", newline)
    if scope.count(marker) != 1:
        raise ValueError("Unexpected subtitle dialog")
    if guard not in scope:
        scope = scope.replace(marker, guard + newline + marker, 1)
        scope = scope.replace(
            b"self._tag ~= Tag.Nothing and not self._dialogPanel:IsActive()",
            b"not self._dialogPanel:IsActive()",
        )
    return data[:start] + scope + data[callbacks_end:]


def patch(directory, source):
    root = Path(directory)
    text = (root / words).read_bytes()
    word_ids = set(re.findall(rb"^ *\[(\d+)\] = \{id = \d+, text = \[=*\[\s*[^]\s]", text, re.M))
    filled = 0
    for table in tables:
        path = root / table
        data = path.read_bytes()
        current = role_row.search(data)
        donor = role_row.search(source[table])
        before, after = current[0], donor[0]
        if number.sub(b"#", before) != number.sub(b"#", after):
            raise ValueError(f"Different table structure: {table}")
        values = iter(number.findall(after))

        def fill(match):
            nonlocal filled
            archived = next(values)
            if match[0] == b"-1" and archived in word_ids:
                filled += 1
                return archived
            return match[0]

        path.write_bytes(data[:current.start()] + number.sub(fill, before) + data[current.end():])
    path = root / dialog
    path.write_bytes(patch_dialog(path.read_bytes()))
    print(filled, "restored subtitle references;", patch_equipment(root, source[role_config]), "weapon links")
    return filled


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--archive", required=True, type=Path, help="EN 78200 donor luacode.nekodata")
    parser.add_argument("--gamedata", required=True, type=Path, help="Target EN gamedata folder")
    args = parser.parse_args()
    source = nekotool.read_files(args.archive, [*tables, role_config])
    target = args.gamedata / "main" / "res"
    files = ("luacode.nekodata", "files.meta")
    with tempfile.TemporaryDirectory(prefix="rw-trials-", dir=target) as tmp:
        stage = Path(tmp)
        for name in files:
            shutil.copy2(target / name, stage / name)
        repack({"meta": stage / files[1], "neko": stage / files[0]},
               target / files[0], lambda directory: patch(directory, source))
        backup = target / "before-trials-client"
        backup.mkdir(exist_ok=True)
        for name in files:
            if not (backup / name).exists():
                shutil.copy2(target / name, backup / name)
        try:
            for name in files:
                (stage / name).replace(target / name)
        except OSError:
            for name in files:
                shutil.copy2(backup / name, target / name)
            raise
