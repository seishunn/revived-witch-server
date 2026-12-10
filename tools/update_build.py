"""Загрузка данных игры «как в оригинале»: игра сама качает данные с нашего сервера.

  python update_build.py patches GAMEDATA OUTDIR IP PORT
      собрать патчи из слоёв base/res каждой части игры (main, голоса, live2d)
      -> OUTDIR/<часть>/patch.meta + <часть>_<from>_<to>.nekodata
  python update_build.py apk XAPK OUTAPK IP PORT KEYDIR
      собрать один APK из xapk (base + main + arm64), адрес обновлений -> IP:PORT, подписать своим ключом
  python update_build.py status GAMEDATA OUTDIR
      собраны ли патчи и не устарели ли они

Прогресс печатается строками {"progress": {...}}, результат — последней строкой JSON.
"""
import hashlib
import io
import json
import os
import re
import struct
import sys
import tempfile
import time
import zipfile
import zlib

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import lz4.block  # noqa: E402
import nekotool  # noqa: E402

PACKAGES = ["main", "audio-ja_JP_Overseas_EN", "overseas_live2d"]
LAYERS = ["base", "res"]


def out(obj):
    print(json.dumps(obj, ensure_ascii=False), flush=True)


def skip(name):
    return name.endswith((".bak", ".orig")) or "before-" in name


def set_host(url, ip, port):
    return re.sub(r"^https?://[^/]+", f"http://{ip}:{port}", url)


def fix_version_meta(vm, ip, port):
    for k in ("versionserver", "downloadserver"):
        if k in vm:
            vm[k] = [set_host(u, ip, port) for u in vm[k]]
    for s in (vm.get("subresource") or {}).values():
        if "versionserver" in s:
            s["versionserver"] = [set_host(u, ip, port) for u in s["versionserver"]]
    return vm


def layer_files(src):
    res = []
    for root, dirs, names in os.walk(src):
        dirs.sort()
        for n in sorted(names):
            if skip(n):
                continue
            rel = os.path.relpath(os.path.join(root, n), src).replace("\\", "/")
            if rel != "files.meta":
                res.append(rel)
    return sorted(res)


def source_stamp(gamedata):
    """Отпечаток исходных слоёв: по нему видно, что данные поменялись после сборки патчей."""
    h = hashlib.sha1()
    for pkg in PACKAGES:
        for layer in LAYERS:
            src = os.path.join(gamedata, pkg, layer)
            if not os.path.isdir(src):
                continue
            for rel in layer_files(src) + ["files.meta"]:
                p = os.path.join(src, *rel.split("/"))
                if os.path.exists(p):
                    st = os.stat(p)
                    h.update(f"{pkg}/{layer}/{rel}:{st.st_size}:{int(st.st_mtime)}\n".encode())
    return h.hexdigest()


# ---------- потоковая упаковка .nekodata (как nekotool.create, но без чтения целиком в память) ----------
class Writer:
    def __init__(self, path):
        self.f = open(path, "wb")
        self.crc = 0
        self.adler = 1
        self.size = 0

    def write(self, b):
        self.f.write(b)
        self.crc = zlib.crc32(b, self.crc)
        self.adler = zlib.adler32(b, self.adler)
        self.size += len(b)

    def close(self):
        self.f.close()
        return {"size": self.size, "crc32": self.crc & 0xFFFFFFFF, "adler32": self.adler & 0xFFFFFFFF}


def pack_layer(src, outfile, overrides, progress):
    """overrides: {rel: bytes} — файлы, которые подменяются (version.meta, cfg.nekodata)."""
    files = layer_files(src)
    for rel in overrides:
        if rel not in files:
            files.append(rel)
    files.sort()
    deletes = []
    try:
        deletes = json.load(open(os.path.join(src, "files.meta"), encoding="utf-8-sig")).get("deletes", []) or []
    except Exception:
        pass
    w = Writer(outfile)
    w.write(nekotool.HEADER)
    metas, fm = [], {}

    def add(rel, chunks):
        offset = w.size
        blocks, crc, csz, pos = [], 0, 0, 0
        adler, rcrc = 1, 0
        for chunk in chunks:
            adler = zlib.adler32(chunk, adler)
            rcrc = zlib.crc32(chunk, rcrc)
            blk = lz4.block.compress(chunk, store_size=False)
            blocks.append((csz, pos))
            w.write(blk)
            crc = zlib.crc32(blk, crc)
            csz += len(blk)
            pos += len(chunk)
            progress(len(chunk))
        metas.append((rel, pos, csz, crc & 0xFFFFFFFF, offset, blocks))
        return {"adler32": adler & 0xFFFFFFFF, "crc32": rcrc & 0xFFFFFFFF, "size": pos}

    def file_chunks(path):
        with open(path, "rb") as fh:
            while True:
                c = fh.read(nekotool.BLOCK)
                if not c:
                    break
                yield c

    def bytes_chunks(b):
        for i in range(0, len(b), nekotool.BLOCK):
            yield b[i:i + nekotool.BLOCK]

    for rel in files:
        if rel in overrides:
            sums = add(rel, bytes_chunks(overrides[rel]))
        else:
            sums = add(rel, file_chunks(os.path.join(src, *rel.split("/"))))
        if rel != "version.meta":
            fm[rel] = sums
    meta_json = json.dumps({"deletes": deletes, "files": dict(sorted(fm.items()))}, separators=(",", ":")).encode()
    add("files.meta", bytes_chunks(meta_json))

    m = bytearray(nekotool.svlq_enc(len(metas)))
    for rel, sz, csz, crc, off, blocks in metas:
        nb = rel.encode("utf-8")
        m += nekotool.svlq_enc(len(nb)) + nb + b"\x02" + nekotool.svlq_enc(sz) + nekotool.svlq_enc(csz)
        m += nekotool.vlq_enc(crc) + nekotool.vlq_enc(off) + nekotool.svlq_enc(len(blocks))
        for d, i in blocks:
            m += nekotool.svlq_enc(d) + nekotool.svlq_enc(i)
    enc = nekotool.chacha20(bytes(m))
    w.write(enc + nekotool.svlq_enc(len(enc))[::-1])
    return w.close()


def patched_cfg(src_cfg, ip, port):
    """cfg.nekodata со списком серверов -> ip:port (как patch_cfg.py, но во временной папке)."""
    import patch_cfg
    base = src_cfg + ".bak" if os.path.exists(src_cfg + ".bak") else src_cfg
    with tempfile.TemporaryDirectory() as tmp:
        d = os.path.join(tmp, "cfg")
        nekotool.extract(base, d)
        patch_cfg.patch_serverlists(d, f"http://{ip}", port)
        for name in os.listdir(d):
            p = os.path.join(d, name)
            if name.endswith(".json"):
                text = open(p, encoding="utf-8-sig").read()
                new = re.sub(r"http://(72\.18\.215\.247:1818|rw-en-static\.revivedwitch\.global|\d+\.\d+\.\d+\.\d+:\d+)",
                             f"http://{ip}:{port}", text)
                if new != text:
                    open(p, "w", encoding="utf-8").write(new)
        o = os.path.join(tmp, "cfg.nekodata")
        nekotool.create(d, o)
        return open(o, "rb").read()


def cmd_patches(gamedata, outdir, ip, port):
    port = int(port)
    plan = []
    for pkg in PACKAGES:
        for layer in LAYERS:
            src = os.path.join(gamedata, pkg, layer)
            if os.path.isfile(os.path.join(src, "version.meta")):
                plan.append((pkg, layer, src))
    if not plan:
        raise SystemExit(json.dumps({"ok": False, "error": "в папке данных нет слоёв base/res"}, ensure_ascii=False))
    total = sum(os.path.getsize(os.path.join(s, *r.split("/"))) for _, _, s in plan for r in layer_files(s))
    done = [0, time.time()]
    stamp = source_stamp(gamedata)

    def progress(n):
        done[0] += n
        if time.time() - done[1] > 1:
            done[1] = time.time()
            out({"progress": {"done": done[0], "total": total}})

    import shutil
    tmpdir = outdir + ".new"
    shutil.rmtree(tmpdir, ignore_errors=True)
    os.makedirs(tmpdir)
    result = {}
    for pkg in PACKAGES:
        patches = []
        os.makedirs(os.path.join(tmpdir, pkg), exist_ok=True)
        for p, layer, src in plan:
            if p != pkg:
                continue
            vm = fix_version_meta(json.load(open(os.path.join(src, "version.meta"), encoding="utf-8-sig")), ip, port)
            overrides = {"version.meta": json.dumps(vm, separators=(",", ":")).encode()}
            if os.path.isfile(os.path.join(src, "cfg.nekodata")):
                overrides["cfg.nekodata"] = patched_cfg(os.path.join(src, "cfg.nekodata"), ip, port)
            name = f"{pkg}_{vm['fromversion']}_{vm['version']}.nekodata"
            out({"progress": {"done": done[0], "total": total, "file": name}})
            sums = pack_layer(src, os.path.join(tmpdir, pkg, name), overrides, progress)
            patches.append({"name": name, "from": vm["fromversion"], "to": vm["version"], **sums})
        patches.sort(key=lambda x: x["from"])
        json.dump(patches, open(os.path.join(tmpdir, pkg, "patch.meta"), "w"), indent=1)
        result[pkg] = {"version": patches[-1]["to"] if patches else 0, "size": sum(x["size"] for x in patches)}
    info = {"ip": ip, "port": port, "time": int(time.time()), "stamp": stamp, "packages": result}
    json.dump(info, open(os.path.join(tmpdir, "build.json"), "w"), indent=1)
    # подменяем старую сборку новой (APK, если есть, переносим)
    old = outdir + ".old"
    if os.path.isdir(outdir):
        shutil.rmtree(old, ignore_errors=True)
        os.rename(outdir, old)
        for f in os.listdir(old):
            if f.endswith(".apk") or f == "apk.json":
                os.rename(os.path.join(old, f), os.path.join(tmpdir, f))
        shutil.rmtree(old, ignore_errors=True)
    os.rename(tmpdir, outdir)
    out({"ok": True, **info})


def cmd_status(gamedata, outdir):
    info = None
    try:
        info = json.load(open(os.path.join(outdir, "build.json")))
    except Exception:
        pass
    apk = None
    try:
        apk = json.load(open(os.path.join(outdir, "apk.json")))
        if not os.path.exists(os.path.join(outdir, "RevivedWitch.apk")):
            apk = None
    except Exception:
        pass
    stale = bool(info) and info.get("stamp") != source_stamp(gamedata)
    out({"ok": True, "patches": info, "stale": stale, "apk": apk})


# ---------- склейка resources.arsc из split-частей (картинки под плотность экрана, языки) ----------
def _chunks(b, pos, end):
    while pos < end:
        t, h, sz = struct.unpack_from("<HHI", b, pos)
        yield pos, t, h, sz
        pos += sz


def _pool_read(b, pos):
    t, h, sz, sc, stc, fl, ss, sts = struct.unpack_from("<HHIIIIII", b, pos)
    if stc:
        raise ValueError("string pool со стилями не поддерживается")
    offs = struct.unpack_from(f"<{sc}I", b, pos + h)
    res = []
    for o in offs:
        p = pos + ss + o
        if fl & 0x100:
            n = b[p]; p += 1
            if n & 0x80:
                p += 1
            n = b[p]; p += 1
            if n & 0x80:
                n = ((n & 0x7F) << 8) | b[p]; p += 1
            res.append(b[p:p + n].decode("utf-8"))
        else:
            n = struct.unpack_from("<H", b, p)[0]; p += 2
            if n & 0x8000:
                n = ((n & 0x7FFF) << 16) | struct.unpack_from("<H", b, p)[0]; p += 2
            res.append(b[p:p + 2 * n].decode("utf-16le"))
    return res, fl


def _pool_build(strings, flags):
    data, offs = bytearray(), []
    utf8 = bool(flags & 0x100)
    for s in strings:
        offs.append(len(data))
        if utf8:
            e = s.encode("utf-8")
            for n in (len(s.encode("utf-16le")) // 2, len(e)):
                data += bytes([n]) if n < 0x80 else bytes([0x80 | (n >> 8), n & 0xFF])
            data += e + b"\0"
        else:
            e = s.encode("utf-16le")
            n = len(e) // 2
            data += struct.pack("<H", n) if n < 0x8000 else struct.pack("<HH", 0x8000 | (n >> 16), n & 0xFFFF)
            data += e + b"\0\0"
    while len(data) % 4:
        data += b"\0"
    hdr = 28
    ss = hdr + 4 * len(strings)
    body = struct.pack(f"<{len(offs)}I", *offs) + bytes(data)
    return struct.pack("<HHIIIIII", 1, hdr, hdr + len(body), len(strings), 0, flags & ~1, ss, 0) + body


def merge_arsc(base, splits):
    """Добавляет в resources.arsc базового APK варианты ресурсов из split-частей."""
    _, _, _, pc = struct.unpack_from("<HHII", base, 0)
    if pc != 1:
        raise ValueError("ожидался один пакет в resources.arsc")
    gpos = 12
    gstr, gfl = _pool_read(base, gpos)
    gidx = {s: i for i, s in enumerate(gstr)}
    ppos = gpos + struct.unpack_from("<I", base, gpos + 4)[0]
    _, ph, psz = struct.unpack_from("<HHI", base, ppos)
    ts_off, _, ks_off, _ = struct.unpack_from("<IIII", base, ppos + 12 + 256)
    types, _ = _pool_read(base, ppos + ts_off)
    keys, kfl = _pool_read(base, ppos + ks_off)
    kidx = {s: i for i, s in enumerate(keys)}
    # содержимое пакета после пулов: список кусков (type_id, bytes)
    body = []
    kpos = ppos + ks_off
    after_pools = kpos + struct.unpack_from("<I", base, kpos + 4)[0]
    for p, t, h, sz in _chunks(base, after_pools, ppos + psz):
        tid = base[p + 8] if t in (0x201, 0x202) else None
        body.append([t, tid, bytearray(base[p:p + sz])])

    def gstring(s):
        if s not in gidx:
            gidx[s] = len(gstr); gstr.append(s)
        return gidx[s]

    def kstring(s):
        if s not in kidx:
            kidx[s] = len(keys); keys.append(s)
        return kidx[s]

    for sb in splits:
        sg, _ = _pool_read(sb, 12)
        sp = 12 + struct.unpack_from("<I", sb, 16)[0]
        _, sh, ssz = struct.unpack_from("<HHI", sb, sp)
        sts, _, sks, _ = struct.unpack_from("<IIII", sb, sp + 12 + 256)
        stypes, _ = _pool_read(sb, sp + sts)
        skeys, _ = _pool_read(sb, sp + sks)
        for p, t, h, sz in _chunks(sb, sp + sh, sp + ssz):
            if t != 0x201:
                continue
            c = bytearray(sb[p:p + sz])
            sid = c[8]
            tid = types.index(stypes[sid - 1]) + 1
            c[8] = tid
            flags, ec, es = c[9], struct.unpack_from("<I", c, 12)[0], struct.unpack_from("<I", c, 16)[0]
            if flags & 1:
                raise ValueError("sparse type не поддерживается")
            offs = struct.unpack_from(f"<{ec}I", c, h)
            for o in offs:
                if o == 0xFFFFFFFF:
                    continue
                e = es + o
                esz, efl, key = struct.unpack_from("<HHI", c, e)
                struct.pack_into("<I", c, e + 4, kstring(skeys[key]))
                vals = []
                if efl & 1:
                    cnt = struct.unpack_from("<I", c, e + 12)[0]
                    vals = [e + esz + 12 * i + 4 for i in range(cnt)]
                else:
                    vals = [e + esz]
                for v in vals:
                    if c[v + 3] == 0x03:
                        idx = struct.unpack_from("<I", c, v + 4)[0]
                        struct.pack_into("<I", c, v + 4, gstring(sg[idx]))
            # typeSpec базы должен покрывать все записи
            for item in body:
                if item[0] == 0x202 and item[1] == tid:
                    spec = item[2]
                    n = struct.unpack_from("<I", spec, 12)[0]
                    if ec > n:
                        spec += b"\0" * (4 * (ec - n))
                        struct.pack_into("<I", spec, 12, ec)
                        struct.pack_into("<I", spec, 4, len(spec))
            last = max(i for i, it in enumerate(body) if it[1] == tid)
            body.insert(last + 1, [0x201, tid, c])
    tpool = bytes(base[ppos + ts_off:kpos])
    kpool = _pool_build(keys, kfl)
    phdr = bytearray(base[ppos:ppos + ph])
    pkg = bytes(phdr) + tpool + kpool + b"".join(bytes(it[2]) for it in body)
    phdr = bytearray(pkg[:ph])
    struct.pack_into("<I", phdr, 4, len(pkg))
    struct.pack_into("<I", phdr, 12 + 256 + 8, ph + len(tpool))
    pkg = bytes(phdr) + pkg[ph:]
    gpool = _pool_build(gstr, gfl)
    return struct.pack("<HHII", 2, 12, 12 + len(gpool) + len(pkg), 1) + gpool + pkg


# ---------- APK ----------
def manifest_no_split_required(axml):
    """android:isSplitRequired=true -> false (иначе APK без split-частей не ставится)."""
    b = bytearray(axml)
    pos = 8
    resmap = []
    while pos < len(b):
        typ, hsz, size = struct.unpack_from("<HHI", b, pos)
        if typ == 0x0180:
            resmap = list(struct.unpack_from(f"<{(size - 8) // 4}I", b, pos + 8))
            break
        pos += size
    if 0x01010591 not in resmap:
        return bytes(b)
    idx = resmap.index(0x01010591)
    pat = struct.pack("<IIHBBI", idx, 0xFFFFFFFF, 8, 0, 0x12, 0xFFFFFFFF)
    i = b.find(pat)
    if i >= 0:
        struct.pack_into("<I", b, i + 16, 0)
    return bytes(b)


def load_key(keydir):
    from cryptography import x509
    from cryptography.hazmat.primitives import hashes, serialization
    from cryptography.hazmat.primitives.asymmetric import rsa
    from cryptography.x509.oid import NameOID
    import datetime
    os.makedirs(keydir, exist_ok=True)
    kp, cp = os.path.join(keydir, "apk_key.pem"), os.path.join(keydir, "apk_cert.der")
    if not (os.path.exists(kp) and os.path.exists(cp)):
        key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
        name = x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, "Revived Witch private server")])
        now = datetime.datetime(2020, 1, 1)
        cert = (x509.CertificateBuilder().subject_name(name).issuer_name(name).public_key(key.public_key())
                .serial_number(x509.random_serial_number()).not_valid_before(now)
                .not_valid_after(now + datetime.timedelta(days=365 * 50)).sign(key, hashes.SHA256()))
        open(kp, "wb").write(key.private_bytes(serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8,
                                               serialization.NoEncryption()))
        open(cp, "wb").write(cert.public_bytes(serialization.Encoding.DER))
    key = serialization.load_pem_private_key(open(kp, "rb").read(), None)
    return key, open(cp, "rb").read()


def lp(b):
    return struct.pack("<I", len(b)) + b


def sign_v2(path, keydir):
    """APK Signature Scheme v2 (Android 7+)."""
    from cryptography.hazmat.primitives import hashes, serialization
    from cryptography.hazmat.primitives.asymmetric import padding
    key, cert = load_key(keydir)
    size = os.path.getsize(path)
    with open(path, "rb") as f:
        f.seek(max(0, size - 65557))
        tail = f.read()
    e = tail.rfind(b"PK\x05\x06")
    eocd = tail[e:]
    cd_size, cd_off = struct.unpack_from("<II", eocd, 12)

    def section_chunks(f, start, length):
        f.seek(start)
        while length > 0:
            c = f.read(min(1 << 20, length))
            length -= len(c)
            yield c

    digests = []
    with open(path, "rb") as f:
        for start, length in ((0, cd_off), (cd_off, cd_size)):
            for c in section_chunks(f, start, length):
                digests.append(hashlib.sha256(b"\xa5" + struct.pack("<I", len(c)) + c).digest())
        digests.append(hashlib.sha256(b"\xa5" + struct.pack("<I", len(eocd)) + eocd).digest())
        f.seek(cd_off)
        cd = f.read(cd_size)
    top = hashlib.sha256(b"\x5a" + struct.pack("<I", len(digests)) + b"".join(digests)).digest()
    ALG = 0x0103  # RSASSA-PKCS1-v1_5 + SHA2-256
    signed = lp(lp(struct.pack("<I", ALG) + lp(top))) + lp(lp(cert)) + lp(b"")
    sig = key.sign(signed, padding.PKCS1v15(), hashes.SHA256())
    pub = key.public_key().public_bytes(serialization.Encoding.DER, serialization.PublicFormat.SubjectPublicKeyInfo)
    signer = lp(signed) + lp(lp(struct.pack("<I", ALG) + lp(sig))) + lp(pub)
    value = lp(lp(signer))
    pair = struct.pack("<QI", 4 + len(value), 0x7109871A) + value
    bsize = len(pair) + 8 + 16
    block = struct.pack("<Q", bsize) + pair + struct.pack("<Q", bsize) + b"APK Sig Block 42"
    new_eocd = bytearray(eocd)
    struct.pack_into("<I", new_eocd, 16, cd_off + len(block))
    with open(path, "r+b") as f:
        f.seek(cd_off)
        f.write(block + cd + bytes(new_eocd))
        f.truncate()


def cmd_apk(xapk, outapk, ip, port, keydir):
    port = int(port)
    x = zipfile.ZipFile(xapk)
    names = x.namelist()
    base_name = next(n for n in names if n.endswith(".apk") and not n.startswith(("config.", "main")))
    configs = [n for n in names if n.startswith("config.") and n.endswith(".apk")]
    parts = [base_name, "main.apk"] + configs
    arsc = merge_arsc(zipfile.ZipFile(io.BytesIO(x.read(base_name))).read("resources.arsc"),
                      [zipfile.ZipFile(io.BytesIO(x.read(c))).read("resources.arsc") for c in configs
                       if "resources.arsc" in zipfile.ZipFile(io.BytesIO(x.read(c))).namelist()])
    tmp = outapk + ".tmp"
    total = sum(x.getinfo(n).file_size for n in parts)
    done = [0, time.time()]
    seen = set()
    vm_info = {}
    with zipfile.ZipFile(tmp, "w", allowZip64=False) as z:
        def add(info, src_open, data=None):
            zi = zipfile.ZipInfo(info.filename, date_time=(2020, 1, 1, 0, 0, 0))
            zi.compress_type = info.compress_type
            zi.external_attr = info.external_attr
            zi.file_size = len(data) if data is not None else info.file_size
            if zi.compress_type == zipfile.ZIP_STORED:
                align = 16384 if zi.filename.endswith(".so") else 4
                hdr = z.fp.tell() + 30 + len(zi.filename.encode("utf-8"))
                zi.extra = b"\0" * ((align - hdr % align) % align)
            with z.open(zi, "w") as dst:
                if data is not None:
                    dst.write(data)
                else:
                    with src_open() as s:
                        while True:
                            c = s.read(1 << 20)
                            if not c:
                                break
                            dst.write(c)
                            done[0] += len(c)
                            if time.time() - done[1] > 1:
                                done[1] = time.time()
                                out({"progress": {"done": done[0], "total": total}})

        for part in parts:
            if part != "main.apk":
                a = zipfile.ZipFile(io.BytesIO(x.read(part)))
            else:
                # main.apk ~1 ГБ: распаковываем во временный файл, чтобы не держать в памяти
                mt = outapk + ".main.tmp"
                with x.open(part) as s, open(mt, "wb") as d:
                    while True:
                        c = s.read(1 << 20)
                        if not c:
                            break
                        d.write(c)
                a = zipfile.ZipFile(mt)
            for info in a.infolist():
                n = info.filename
                if n in seen or n.startswith("META-INF/") or n == "stamp-cert-sha256" or info.is_dir():
                    continue
                if part != base_name and n in ("AndroidManifest.xml", "resources.arsc"):
                    continue
                seen.add(n)
                if n == "resources.arsc":
                    add(info, None, arsc)
                elif n == "AndroidManifest.xml":
                    add(info, None, manifest_no_split_required(a.read(n)))
                elif n == "assets/gamedata/main/version.meta":
                    vm = fix_version_meta(json.loads(a.read(n).decode("utf-8-sig")), ip, port)
                    vm_info = {"version": vm.get("version"), "versionserver": vm.get("versionserver")}
                    add(info, None, json.dumps(vm, indent=4).encode())
                else:
                    add(info, lambda a=a, n=n: a.open(n))
            a.close()
            if part == "main.apk":
                os.remove(mt)
    out({"progress": {"done": total, "total": total, "file": "подпись"}})
    sign_v2(tmp, keydir)
    os.replace(tmp, outapk)
    info = {"ip": ip, "port": port, "time": int(time.time()), "size": os.path.getsize(outapk), **vm_info}
    json.dump(info, open(os.path.join(os.path.dirname(outapk), "apk.json"), "w"), indent=1)
    out({"ok": True, **info})


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    cmd = sys.argv[1]
    try:
        if cmd == "patches":
            cmd_patches(*sys.argv[2:6])
        elif cmd == "apk":
            cmd_apk(*sys.argv[2:7])
        elif cmd == "status":
            cmd_status(*sys.argv[2:4])
        else:
            print(__doc__)
    except SystemExit:
        raise
    except Exception as e:
        import traceback
        traceback.print_exc()
        out({"ok": False, "error": f"{type(e).__name__}: {e}"})
        sys.exit(1)


if __name__ == "__main__":
    main()
