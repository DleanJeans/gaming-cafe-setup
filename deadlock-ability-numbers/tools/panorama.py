"""Compile Panorama layouts/scripts and write VPKs without Valve's Windows-only resourcecompiler.

Covers what this mod needs: <styles>/<scripts> includes and panels with attributes (no snippets).
Binary KV3 v5, LZ4 with literals only."""
import struct
import zlib
from xml.parsers import expat

GENERIC = bytes.fromhex("7c161274e9069846aff2e63eb59037e7")


class U32(int):
    """An integer stored as unsigned."""


def _lz4(data):
    """One LZ4 block holding only literals."""
    n, out = len(data), bytearray()
    out.append(min(n, 15) << 4)
    if n >= 15:
        n -= 15
        out += b"\xff" * (n // 255) + bytes([n % 255])
    return bytes(out) + data


def kv3(root):
    strings, types, words, sizes, arrays = {}, bytearray(), [], [], 0

    def sid(s):
        return strings.setdefault(s, len(strings)) if s else 0xFFFFFFFF

    def put(v):
        nonlocal arrays
        if v is None:
            types.append(1)
        elif v is True or v is False:
            types.append(13 if v else 14)
        elif isinstance(v, str):
            types.append(6); words.append(sid(v))
        elif isinstance(v, int):
            if v == 0:
                types.append(15)
            elif v == 1:
                types.append(16)
            else:
                types.append(12 if isinstance(v, U32) else 11); words.append(v & 0xFFFFFFFF)
        elif isinstance(v, dict):
            types.append(9); sizes.append(len(v))
            for k, x in v.items():
                words.append(sid(k)); put(x)
        else:
            types.append(8); arrays += 1; words.append(len(v))
            for x in v:
                put(x)

    put(root)
    text = b"".join(s.encode() + b"\0" for s in strings)
    b1 = text + b"\0" * (-len(text) % 4) + struct.pack("<I", len(strings))
    b2 = struct.pack(f"<{len(sizes)}I", *sizes) + struct.pack(f"<{len(words)}I", *words) + bytes(types) + struct.pack("<I", 0xFFEEDD00)
    c1, c2 = _lz4(b1), _lz4(b2)
    head = struct.pack("<IHH", 1, 0, 0x4000) + struct.pack("<4I", len(text), 1, 0, len(types))
    head += struct.pack("<2H", len(sizes), arrays) + struct.pack("<2I", len(b1) + len(b2), len(c1) + len(c2))
    head += struct.pack("<4I", 0, 0, 0, 0) + struct.pack("<4I", len(b1), len(c1), len(b2), len(c2))
    head += struct.pack("<8I", 0, 0, len(words), 0, 0, len(sizes), arrays, 0)
    return b"\x053VK" + GENERIC + head + c1 + c2


def resource(blocks, kind):
    table, body, at = b"", b"", 16 + 12 * len(blocks)
    start = at + (-at % 16)
    body = b"\0" * (start - at)
    for i, (name, data) in enumerate(blocks):
        pos = at + len(body)
        pad = -pos % 16
        body += b"\0" * pad
        table += struct.pack("<4sII", name, pos + pad - (16 + 12 * i + 4), len(data))
        body += data
    return struct.pack("<IHHII", at + len(body), 12, kind, 8, len(blocks)) + table + body


def edit_info(path, source, label, version, compiler="CompilePanorama"):
    dep = lambda name, crc, optional: {
        "m_RelativeFilename": name, "m_SearchPath": "citadel_addons/ability-numbers", "m_nFileCRC": U32(crc),
        "m_bOptional": optional, "m_bFileExists": not optional, "m_bIsGameFile": False}
    special = lambda s, v: {"m_String": s, "m_CompilerIdentifier": compiler, "m_nFingerprint": U32(v), "m_nUserData": U32(0)}
    return kv3({
        "m_InputDependencies": [dep(path, zlib.crc32(source), False)],
        "m_AdditionalInputDependencies": [],
        "m_ArgumentDependencies": [{"m_ParameterName": "___OverrideInputData___", "m_ParameterType": "BinaryBlobArg",
                                    "m_nFingerprint": U32(0), "m_nFingerprintDefault": U32(0)}],
        "m_SpecialDependencies": [special(f"{label} Compiler Version", version), special("Panorama Preprocessor Presence/Version", 0)],
        "m_SpecialInputDependencies": [], "m_AdditionalRelatedFiles": [], "m_ChildResourceList": [], "m_WeakReferenceList": [],
        "m_SearchableUserData": {"IsChildResource": 0}, "m_SubassetReferences": None, "m_SubassetDefinitions": None})


def layout_ast(source):
    """Panorama's syntax tree for a layout, with the line/column of every tag name."""
    stack, root = [], None
    parser = expat.ParserCreate()
    parser.ordered_attributes = True

    def start(tag, attrs):
        nonlocal root
        node = {"tag": tag, "attrs": list(zip(attrs[::2], attrs[1::2])), "kids": [],
                "pos": [parser.CurrentLineNumber, parser.CurrentColumnNumber + 2]}
        if stack:
            stack[-1]["kids"].append(node)
        else:
            root = node
        stack.append(node)

    parser.StartElementHandler = start
    parser.EndElementHandler = lambda tag: stack.pop()
    parser.Parse(source, True)

    def wrap(node, children, always_list=False):
        if always_list or len(children) > 1:
            node["vecChildren"] = children
        elif children:
            node["child"] = children[0]
        return node

    def include(n):
        name = dict(n["attrs"])["src"].removeprefix("s2r://")
        return {"eType": "INCLUDE", "child": {"eType": "REFERENCE_COMPILED", "name": name}, "sourceLineColumn": n["pos"]}

    def convert(n):
        if n["tag"] == "snippets":
            raise ValueError("snippets are not supported")
        if n["tag"] in ("styles", "scripts"):
            node = wrap({"eType": n["tag"].upper()}, [include(k) for k in n["kids"]])
        else:
            attrs = [{"eType": "PANEL_ATTRIBUTE", "name": k, "child": {"eType": "PANEL_ATTRIBUTE_VALUE", "name": v}} for k, v in n["attrs"]]
            node = wrap({"eType": "PANEL", "name": n["tag"]}, attrs + [convert(k) for k in n["kids"]])
        node["sourceLineColumn"] = n["pos"]
        return node

    top = wrap({"eType": "ROOT"}, [convert(k) for k in root["kids"]], True)
    top["sourceLineColumn"] = []
    return {"m_AST": {"m_pRoot": top}}


def compile_layout(path, source):
    data = struct.pack("<IH", zlib.crc32(source), 0)
    return resource([(b"RED2", edit_info(path, source, "Panorama Layout", 14)), (b"DATA", data), (b"LaCo", kv3(layout_ast(source)))], 3)


def compile_script(path, source):
    return resource([(b"RED2", edit_info(path, source, "JavaScript", 4, "CompileJavaScript")), (b"DATA", source)], 4)


def write_vpk(files):
    tree, blob, dirs = b"", b"", {}
    for name, data in files.items():
        folder, _, file = name.rpartition("/")
        stem, _, ext = file.rpartition(".")
        dirs.setdefault(ext, {}).setdefault(folder, []).append((stem, data))
    for ext in sorted(dirs):
        tree += ext.encode() + b"\0"
        for folder in sorted(dirs[ext]):
            tree += folder.encode() + b"\0"
            for stem, data in sorted(dirs[ext][folder]):
                tree += stem.encode() + b"\0" + struct.pack("<IHHIIH", zlib.crc32(data), 0, 0x7FFF, len(blob), len(data), 0xFFFF)
                blob += data
            tree += b"\0"
        tree += b"\0"
    tree += b"\0"
    return struct.pack("<7I", 0x55AA1234, 2, len(tree), len(blob), 0, 0, 0) + tree + blob
