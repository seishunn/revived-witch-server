"""Перевод веб-панели сервера (переключатель RU / EN).

Панель написана по-русски. Английский делает сама страница: находит русские строки и меняет их по словарю
SLeepRW-Public/src/admin/i18n/en.json ({русский: английский}). В ключе {1}, {2}… — подставляемые части
(строка из шаблона `…${x}…`), в переводе их можно переставлять.

  python panel_i18n.py extract   — собрать все русские строки панели и сервера → i18n/strings.json,
                                   вывести, сколько ещё без перевода (их список — i18n/missing.json)

Строки берутся из panel.html (разметка и строки в JS) и из серверных файлов, чьи тексты видны в панели
(ошибки, подписи событий, функций, точек перемотки…).
"""
import html
import json
import os
import re
import sys
from html.parser import HTMLParser

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "SLeepRW-Public"))
ADMIN = os.path.join(ROOT, "src", "admin")
I18N = os.path.join(ADMIN, "i18n")
SERVER_FILES = [
    "src/admin/AdminRouter.ts", "src/admin/Notices.ts", "src/admin/SettingsFile.ts",
    "src/data/common/Shop/ShopConfig.ts", "src/data/common/Gacha/GachaConfig.ts",
    "src/data/common/Progress/Progress.ts", "src/data/common/Dev/Snapshots.ts", "src/data/common/Dev/Rewind.ts",
    "src/data/common/Battle/RewardsCatalog.ts", "src/data/common/Battle/Rewards.ts",
    "src/data/common/Activity/Events.ts",
]
CYR = re.compile(r"[А-Яа-яЁё]")
PH = "\x00"  # ${…}
NL = chr(10)
ATTRS = ("title", "placeholder", "aria-label", "alt", "value", "data-tip", "label")


def norm(s):
    return re.sub(r"\s+", " ", s).strip()


def unescape_js(s):
    def rep(m):
        c = m.group(1)
        return {"n": "\n", "t": "\t", "r": "", "0": "\0"}.get(c, c)
    s = re.sub(r"\\u\{?([0-9a-fA-F]{4,5})\}?", lambda m: chr(int(m.group(1), 16)), s)
    return re.sub(r"\\(.)", rep, s, flags=re.S)


def js_strings(src):
    """Строковые литералы JS/TS: ('…' | "…" | `…` с ${…} → PH). Комментарии и регулярки пропускаются,
    код внутри ${…} разбирается тем же сканером (там тоже бывают строки, шаблоны и регулярки)."""
    out = []
    n = len(src)

    def template(i):
        buf = []
        while i < n:
            c = src[i]
            if c == "\\":
                buf.append(src[i:i + 2]); i += 2; continue
            if c == "`":
                return "".join(buf), i + 1
            if c == "$" and i + 1 < n and src[i + 1] == "{":
                i = code(i + 2, True)
                buf.append(PH); continue
            buf.append(c); i += 1
        return "".join(buf), i

    def code(i, in_expr):
        prev = "("
        depth = 0
        while i < n:
            c = src[i]
            if c == "/" and i + 1 < n and src[i + 1] == "/":
                j = src.find(NL, i); i = n if j < 0 else j; continue
            if c == "/" and i + 1 < n and src[i + 1] == "*":
                j = src.find("*/", i + 2); i = n if j < 0 else j + 2; continue
            if c == "/" and (prev in "(,=:[!&|?{};+-*%<>~^" or src[max(0, i - 7):i].rstrip().endswith("return")):
                j, cls = i + 1, False
                while j < n and src[j] != NL:
                    if src[j] == "\\": j += 2; continue
                    if src[j] == "[": cls = True
                    elif src[j] == "]": cls = False
                    elif src[j] == "/" and not cls: break
                    j += 1
                i = j + 1; prev = "x"; continue
            if c in "'\"":
                j = i + 1
                while j < n and src[j] != c and src[j] != NL:
                    j += 2 if src[j] == "\\" else 1
                out.append(("lit", src[i + 1:j])); i = j + 1; prev = "x"; continue
            if c == "`":
                t, i = template(i + 1)
                out.append(("tpl", t)); prev = "x"; continue
            if in_expr:
                if c == "{": depth += 1
                elif c == "}":
                    if depth == 0: return i + 1
                    depth -= 1
            if not c.isspace():
                prev = c if not (c.isalnum() or c in "_$") else "x"
            i += 1
        return i

    code(0, False)
    return out


def runs_of(text):
    """Строка (возможно, с HTML) → куски текста, как они окажутся в узлах страницы, + значения атрибутов."""
    res = []
    for tag in re.findall(r"<[a-zA-Z][^<>]*>", text):
        for name, val in re.findall(r"([\w-]+)=\"([^\"]*)\"", tag) + re.findall(r"([\w-]+)='([^']*)'", tag):
            if name in ATTRS and CYR.search(val):
                res.append(val)
    parts = re.split(r"<[a-zA-Z/!][^<>]*>", text)
    res.extend(parts)
    return [r for r in res if CYR.search(r)]


def to_key(s):
    s = norm(html.unescape(s))
    k = 0
    def ph(_):
        nonlocal k
        k += 1
        return "{" + str(k) + "}"
    return re.sub(PH, ph, s)


def lines_of(s):
    # confirm/prompt с \n: каждая строка — отдельно
    return [x for x in s.split("\n") if CYR.search(x)] if "\n" in s else []


class StaticHTML(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.out, self.skip = [], 0

    def handle_starttag(self, tag, attrs):
        if tag in ("script", "style"):
            self.skip += 1
        for name, val in attrs:
            if name in ATTRS and val and CYR.search(val):
                self.out.append(val)

    def handle_endtag(self, tag):
        if tag in ("script", "style"):
            self.skip -= 1

    def handle_data(self, data):
        if not self.skip and CYR.search(data):
            self.out.append(data)


def collect():
    keys = set()
    panel = open(os.path.join(ADMIN, "panel.html"), encoding="utf-8").read()
    p = StaticHTML(); p.feed(panel)
    keys.update(to_key(x) for x in p.out)
    for m in re.finditer(r"<script>(.*?)</script>", panel, re.S):
        for kind, val in js_strings(m.group(1)):
            val = unescape_js(val)
            for r in runs_of(val):
                keys.add(to_key(r))
                keys.update(to_key(x) for x in lines_of(r))
    # CSS content: "…"
    for m in re.finditer(r"content:\s*\"([^\"]*[А-Яа-яЁё][^\"]*)\"", panel):
        keys.add(norm(m.group(1)))
    for f in SERVER_FILES:
        path = os.path.join(ROOT, f)
        if not os.path.exists(path):
            continue
        src = open(path, encoding="utf-8").read()
        src = "\n".join(l for l in src.split("\n") if "console." not in l)
        for kind, val in js_strings(src):
            val = unescape_js(val)
            for r in runs_of(val):
                keys.add(to_key(r))
    keys.discard("")
    return sorted(k for k in keys if CYR.search(k))


def main():
    if len(sys.argv) < 2 or sys.argv[1] != "extract":
        print(__doc__); return
    os.makedirs(I18N, exist_ok=True)
    keys = collect()
    json.dump(keys, open(os.path.join(I18N, "strings.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=0)
    try:
        en = json.load(open(os.path.join(I18N, "en.json"), encoding="utf-8"))
    except Exception:
        en = {}
    missing = [k for k in keys if k not in en]
    json.dump(missing, open(os.path.join(I18N, "missing.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=0)
    print(json.dumps({"strings": len(keys), "translated": len(keys) - len(missing), "missing": len(missing),
                      "chars": sum(len(k) for k in missing)}, ensure_ascii=False))


if __name__ == "__main__":
    main()
