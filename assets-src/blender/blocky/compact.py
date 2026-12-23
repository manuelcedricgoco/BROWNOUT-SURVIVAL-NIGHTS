"""Makes a GLB smaller without leaving the format: shades, texture places and bone weights need no 32 bits each."""

import json
import struct

import numpy as np

READ = {5121: np.uint8, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
PARTS = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4, "MAT4": 16}
#: Attribute: the type it is stored as. All of these are allowed by glTF itself, without an extension.
SMALLER = {"COLOR_0": np.uint8, "TEXCOORD_0": np.uint16, "WEIGHTS_0": np.uint8, "JOINTS_0": np.uint8}
CODES = {np.uint8: 5121, np.uint16: 5123}


def compact(path):
    with open(path, "rb") as file:
        whole = file.read()
    length = struct.unpack_from("<I", whole, 12)[0]
    data = json.loads(whole[20 : 20 + length])
    binary = whole[28 + length :]

    def values(accessor):
        view = data["bufferViews"][accessor["bufferView"]]
        kind, parts = READ[accessor["componentType"]], PARTS[accessor["type"]]
        start = view.get("byteOffset", 0) + accessor.get("byteOffset", 0)
        assert "byteStride" not in view
        return np.frombuffer(binary, kind, accessor["count"] * parts, start).reshape(-1, parts)

    changed = {}
    for mesh in data["meshes"]:
        for primitive in mesh["primitives"]:
            for name, index in primitive["attributes"].items():
                if name in SMALLER:
                    changed[index] = (name, SMALLER[name])
    pieces, views, size = [], [], 0
    for index, accessor in enumerate(data["accessors"]):
        found = values(accessor)
        if index in changed:
            name, kind = changed[index]
            if name != "JOINTS_0":
                most = np.iinfo(kind).max
                before = found if found.dtype.kind == "f" else found / np.iinfo(found.dtype).max
                found = np.round(np.clip(before, 0, 1) * most).astype(kind)
                accessor["normalized"] = True
            else:
                found = found.astype(kind)
            accessor["componentType"] = CODES[kind]
            accessor.pop("min", None), accessor.pop("max", None)
        view = data["bufferViews"][accessor["bufferView"]]
        chunk = found.tobytes()
        chunk += b"\0" * (-len(chunk) % 4)
        views.append({"buffer": 0, "byteOffset": size, "byteLength": len(chunk), **({"target": view["target"]} if "target" in view else {})})
        accessor["bufferView"] = index
        accessor.pop("byteOffset", None)
        pieces.append(chunk)
        size += len(chunk)
    assert not data.get("images")
    data["bufferViews"], data["buffers"] = views, [{"byteLength": size}]
    text = json.dumps(data, separators=(",", ":")).encode()
    text += b" " * (-len(text) % 4)
    body = b"".join(pieces)
    with open(path, "wb") as file:
        file.write(struct.pack("<III", 0x46546C67, 2, 28 + len(text) + len(body)))
        file.write(struct.pack("<II", len(text), 0x4E4F534A) + text)
        file.write(struct.pack("<II", len(body), 0x004E4942) + body)
