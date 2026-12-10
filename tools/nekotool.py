"""Python port of nekofs (https://github.com/dormant-witch/nekofs).

Usage:
  python nekotool.py x FILE.nekodata OUTDIR      extract
  python nekotool.py c SRCDIR OUT.nekodata       pack (also rewrites SRCDIR/files.meta)
  python nekotool.py m FILE                      print {adler32, crc32, size} of a file
"""
import json
import os
import struct
import sys
import zlib

import lz4.block

KEY = bytes.fromhex("a5057f03aa62829ac7dc4c64f9f7f428b414e71516e2c3a8de9c77f9880f2ed4")
NONCE = bytes.fromhex("0200010901000100")
HEADER = b"pixelneko filesystem\0\0\0\0\1"
BLOCK = 32768


# ---------- ChaCha20 (original 64-bit counter / 64-bit nonce variant) ----------
def _rotl(v, c):
    return ((v << c) & 0xFFFFFFFF) | (v >> (32 - c))


def _qr(s, a, b, c, d):
    s[a] = (s[a] + s[b]) & 0xFFFFFFFF; s[d] = _rotl(s[d] ^ s[a], 16)
    s[c] = (s[c] + s[d]) & 0xFFFFFFFF; s[b] = _rotl(s[b] ^ s[c], 12)
    s[a] = (s[a] + s[b]) & 0xFFFFFFFF; s[d] = _rotl(s[d] ^ s[a], 8)
    s[c] = (s[c] + s[d]) & 0xFFFFFFFF; s[b] = _rotl(s[b] ^ s[c], 7)


def chacha20(data: bytes) -> bytes:
    # nekofs puts len(data) into the counter slot (quirk of the original tool)
    counter = len(data)
    const = struct.unpack("<4I", b"expand 32-byte k")
    key = struct.unpack("<8I", KEY)
    nonce = struct.unpack("<2I", NONCE)
    out = bytearray()
    for i in range(0, len(data), 64):
        st = list(const + key + (counter & 0xFFFFFFFF, counter >> 32) + nonce)
        w = st[:]
        for _ in range(10):
            _qr(w, 0, 4, 8, 12); _qr(w, 1, 5, 9, 13); _qr(w, 2, 6, 10, 14); _qr(w, 3, 7, 11, 15)
            _qr(w, 0, 5, 10, 15); _qr(w, 1, 6, 11, 12); _qr(w, 2, 7, 8, 13); _qr(w, 3, 4, 9, 14)
        ks = struct.pack("<16I", *[(w[j] + st[j]) & 0xFFFFFFFF for j in range(16)])
        chunk = data[i:i + 64]
        out += bytes(a ^ b for a, b in zip(chunk, ks))
        counter += 1
    return bytes(out)


# ---------- VLQ ----------
def vlq_enc(v):
    out = bytearray()
    while v >= 0x80:
        out.append((v & 0x7F) | 0x80)
        v >>= 7
    out.append(v)
    return bytes(out)


def svlq_enc(v):
    return vlq_enc(((v << 1) | (v >> 63)) & 0xFFFFFFFFFFFFFFFF)


def vlq_dec(buf, pos):
    v = shift = 0
    while True:
        b = buf[pos]; pos += 1
        v |= (b & 0x7F) << shift
        shift += 7
        if b < 0x80:
            return v, pos


def svlq_dec(buf, pos):
    v, pos = vlq_dec(buf, pos)
    return (v >> 1) | ((v & 1) << 63), pos


# ---------- read ----------
def read_meta(data: bytes):
    tail = data[-5:][::-1]
    mlen, vlen = svlq_dec(tail, 0)
    raw = data[len(data) - mlen - vlen: len(data) - vlen]
    m = chacha20(raw)
    count, p = svlq_dec(m, 0)
    entries = []
    for _ in range(count):
        nlen, p = svlq_dec(m, p)
        name = m[p:p + nlen].decode("utf-8"); p += nlen
        tag = m[p]; p += 1
        e = {"name": name, "tag": tag}
        if tag == 2:
            e["size"], p = svlq_dec(m, p)
            e["csize"], p = svlq_dec(m, p)
            e["crc"], p = vlq_dec(m, p)
            e["offset"], p = vlq_dec(m, p)
            nb, p = svlq_dec(m, p)
            blocks = []
            for _ in range(nb):
                d, p = svlq_dec(m, p)
                i, p = svlq_dec(m, p)
                blocks.append((d, i))
            e["blocks"] = blocks
        else:
            e["size"], p = svlq_dec(m, p)
            e["crc"], p = vlq_dec(m, p)
            e["offset"], p = vlq_dec(m, p)
            p += 1
        entries.append(e)
    if p != len(m):
        raise ValueError(f"metadata parse leftover {len(m) - p} bytes")
    return entries


def read_files(nekofile, names):
    """Достаёт из пакета только указанные файлы: {имя: bytes} (отсутствующих в пакете в ответе нет)."""
    data = open(nekofile, "rb").read()
    out = {}
    for e in read_meta(data):
        if e["name"] not in names:
            continue
        off = e["offset"]
        if e["tag"] == 2:
            pos = e["blocks"] + [(e["csize"], e["size"])]
            buf = bytearray()
            for (d1, i1), (d2, i2) in zip(pos, pos[1:]):
                buf += lz4.block.decompress(data[off + d1: off + d2], uncompressed_size=i2 - i1)
            out[e["name"]] = bytes(buf)
        else:
            out[e["name"]] = data[off: off + e["size"]]
    return out


def extract(nekofile, outdir):
    data = open(nekofile, "rb").read()
    entries = read_meta(data)
    for e in entries:
        path = os.path.join(outdir, *e["name"].split("/"))
        os.makedirs(os.path.dirname(path) or ".", exist_ok=True)
        off = e["offset"]
        if e["tag"] == 2:
            pos = e["blocks"] + [(e["csize"], e["size"])]
            out = bytearray()
            for (d1, i1), (d2, i2) in zip(pos, pos[1:]):
                blk = data[off + d1: off + d2]
                out += lz4.block.decompress(blk, uncompressed_size=i2 - i1)
        else:
            out = data[off: off + e["size"]]
        with open(path, "wb") as f:
            f.write(out)
        print(f"  {e['name']}  ({e['size']} bytes)")
    return entries


# ---------- write ----------
def checksums(buf: bytes):
    return {"adler32": zlib.adler32(buf) & 0xFFFFFFFF, "crc32": zlib.crc32(buf) & 0xFFFFFFFF, "size": len(buf)}


def create(srcdir, outfile):
    files = []
    for root, _, names in os.walk(srcdir):
        for n in names:
            full = os.path.join(root, n)
            rel = os.path.relpath(full, srcdir).replace("\\", "/")
            if rel != "files.meta":
                files.append(rel)
    files.sort()
    # список удалённых файлов (deletes) из старого files.meta нужно сохранить — пакет-патч
    # с его помощью убирает файлы базового пакета
    deletes = []
    old_meta = os.path.join(srcdir, "files.meta")
    if os.path.exists(old_meta):
        try:
            deletes = json.load(open(old_meta, "r", encoding="utf-8-sig")).get("deletes", []) or []
        except Exception:
            deletes = []
    out = bytearray(HEADER)
    metas = []
    fm = {}

    def add(rel, buf):
        offset = len(out)
        blocks, crc, csz = [], 0, 0
        for i in range(0, max(len(buf), 1), BLOCK):
            chunk = buf[i:i + BLOCK]
            if not chunk:
                break
            blk = lz4.block.compress(chunk, mode="high_compression", store_size=False)
            blocks.append((csz, i))
            out.extend(blk)
            crc = zlib.crc32(blk, crc)
            csz += len(blk)
        metas.append((rel, len(buf), csz, crc & 0xFFFFFFFF, offset, blocks))

    for rel in files:
        buf = open(os.path.join(srcdir, *rel.split("/")), "rb").read()
        if rel != "version.meta":
            fm[rel] = checksums(buf)
        add(rel, buf)
    meta_json = json.dumps({"deletes": deletes, "files": dict(sorted(fm.items()))}, separators=(",", ":")).encode()
    with open(os.path.join(srcdir, "files.meta"), "wb") as f:
        f.write(meta_json)
    add("files.meta", meta_json)

    m = bytearray(svlq_enc(len(metas)))
    for rel, sz, csz, crc, off, blocks in metas:
        nb = rel.encode("utf-8")
        m += svlq_enc(len(nb)) + nb + b"\x02" + svlq_enc(sz) + svlq_enc(csz) + vlq_enc(crc) + vlq_enc(off)
        m += svlq_enc(len(blocks))
        for d, i in blocks:
            m += svlq_enc(d) + svlq_enc(i)
    enc = chacha20(bytes(m))
    out += enc + svlq_enc(len(enc))[::-1]
    with open(outfile, "wb") as f:
        f.write(out)
    print(f"packed {len(metas)} files -> {outfile} ({len(out)} bytes)")


if __name__ == "__main__":
    cmd = sys.argv[1]
    if cmd == "x":
        extract(sys.argv[2], sys.argv[3])
    elif cmd == "c":
        create(sys.argv[2], sys.argv[3])
    elif cmd == "m":
        print(json.dumps(checksums(open(sys.argv[2], "rb").read())))
    else:
        print(__doc__)
