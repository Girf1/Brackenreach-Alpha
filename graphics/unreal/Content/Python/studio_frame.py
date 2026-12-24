"""Read Brackenreach's embedded character geometry and match it to the editor's axes."""

from dataclasses import dataclass
from hashlib import sha256
import json
from math import cos, isfinite, radians, sin
from pathlib import Path
import re
import struct
import zlib


VIEWS = ("portrait", "loadout")
LIGHTS = ("studio", "amber", "overcast")
MAX_BYTES = 64 * 1024 * 1024


def vector(value):
    if (not isinstance(value, list) or len(value) != 3 or
            any(type(n) not in (int, float) or not isfinite(n) or abs(n) > 20 for n in value)):
        raise ValueError("Invalid character coordinate.")
    return tuple(value)


def check_buffers(doc, binary_size):
    length = doc["buffers"][0]["byteLength"]
    if type(length) is not int or not 0 < length <= binary_size <= length + 3:
        raise ValueError("The embedded character buffer size is inconsistent.")
    views = doc["bufferViews"]
    for view in views:
        offset, size = view.get("byteOffset", 0), view["byteLength"]
        if view["buffer"] != 0 or offset < 0 or size < 1 or offset + size > length:
            raise ValueError("A geometry section exceeds its embedded buffer.")
    for accessor in doc["accessors"]:
        kind = accessor["componentType"], accessor["type"]
        size = {(5126, "VEC3"): 12, (5126, "VEC4"): 16, (5123, "SCALAR"): 2, (5125, "SCALAR"): 4}.get(kind)
        index, offset, count = accessor["bufferView"], accessor.get("byteOffset", 0), accessor["count"]
        if not size or type(index) is not int or not 0 <= index < len(views) or count < 1 or offset < 0:
            raise ValueError("Unsupported character accessor.")
        view = views[index]
        stride = view.get("byteStride", size)
        if stride < size or offset + (count - 1) * stride + size > view["byteLength"]:
            raise ValueError("A character accessor exceeds its geometry section.")


@dataclass(frozen=True)
class Snapshot:
    path: Path
    digest: str
    recipe: str
    lighting: str
    frame: tuple
    bounds: tuple
    sockets: dict
    materials: int
    pigments: dict


def read_snapshot(folder, view):
    source = folder / (view + ".glb")
    if source.resolve().parent != folder or not 20 <= source.stat().st_size <= MAX_BYTES:
        raise ValueError("Character export is linked outside its folder or has an invalid size.")
    data = source.read_bytes()
    magic, version, total, size, chunk = struct.unpack_from("<4sIII4s", data)
    if (magic, version, total, chunk) != (b"glTF", 2, len(data), b"JSON") or not 2 <= size <= 2**22:
        raise ValueError("Expected a binary glTF 2.0 character export.")
    doc = json.loads(data[20:20 + size])
    bin_size, kind = struct.unpack_from("<I4s", data, 20 + size)
    buffers = doc["buffers"]
    if (doc["asset"].get("generator") != "Brackenreach" or doc["asset"].get("version") != "2.0"
            or set(doc.get("extensionsUsed", ())) - {"KHR_materials_unlit"}
            or kind != b"BIN\0" or 28 + size + bin_size != total or len(buffers) != 1 or "uri" in buffers[0]
            or doc.get("images") or doc.get("textures") or len(doc["meshes"]) != 1):
        raise ValueError("The studio requires one self-contained character mesh.")
    check_buffers(doc, bin_size)
    meta = doc["asset"]["extras"]["brackenreach"]
    recipe = meta["recipeDigest"]
    if not re.fullmatch(r"[a-f0-9]{64}", recipe) or meta["view"] != view or meta["lighting"] not in LIGHTS:
        raise ValueError("Invalid character recipe, view, or lighting.")
    camera = meta[view]
    center, width, pitch = (camera[k] for k in ("center", "zoom", "pitch"))
    if not (-5 <= center <= 10 and .05 <= width <= 15 and -.8 <= pitch <= .8):
        raise ValueError("Character camera is outside the supported frame.")
    parts = doc["meshes"][0]["primitives"]
    positions = [doc["accessors"][p["attributes"]["POSITION"]] for p in parts]
    mins = [vector(a["min"]) for a in positions]
    maxes = [vector(a["max"]) for a in positions]
    bounds = (tuple(map(min, zip(*mins))), tuple(map(max, zip(*maxes))))
    sockets = {}
    for node in doc["nodes"]:
        if "mesh" in node or "translation" not in node:
            continue
        name = node["name"]
        if not re.fullmatch(r"[A-Za-z][A-Za-z0-9_]{0,63}", name) or name in sockets:
            raise ValueError("Invalid attachment socket name.")
        sockets[name] = vector(node["translation"])
    pigments = {}
    finishes = {"matte": 0, "metal": 1, "gem": 2, "unlit": 3, "ink": 3}
    for i, mat in enumerate(doc["materials"]):
        name = mat["name"]
        kind = name.split("_", 1)[0]
        color = mat["pbrMetallicRoughness"]["baseColorFactor"]
        if (kind not in finishes or name != f"{kind}_{i}" or len(color) != 4 or color[-1] != 1 or
                any(type(c) not in (int, float) or not 0 <= c <= 1 for c in color)):
            raise ValueError("Invalid named character pigment or finish.")
        srgb = tuple(12.92*c if c <= .0031308 else 1.055*c**(1/2.4)-.055 for c in color[:3])
        pigments[name] = (srgb, finishes[kind])
    return Snapshot(source, sha256(data).hexdigest(), recipe, meta["lighting"],
                    (center, width, pitch), bounds, sockets, len(pigments), pigments)


def interchange_bytes(snapshot):
    """Pass the checked mesh to Unreal without the game's nested camera data."""
    # Interchange reads asset extras as string tags. The studio has already
    # extracted and checked the structured recipe, framing and light settings.
    with snapshot.path.open("rb") as source:
        data = source.read(MAX_BYTES + 1)
    if len(data) > MAX_BYTES or sha256(data).hexdigest() != snapshot.digest:
        raise ValueError("Character export changed after validation.")
    size, = struct.unpack_from("<I", data, 12)
    doc = json.loads(data[20:20 + size])
    del doc["asset"]["extras"]
    compact = json.dumps(doc, separators=(",", ":"), allow_nan=False).encode("utf-8")
    # Rebuild the two size fields. Python can format floats differently.
    compact += b" " * (-len(compact) % 4)
    binary = data[20 + size:]
    header = struct.pack("<4sIII4s", b"glTF", 2, 20 + len(compact) + len(binary), len(compact), b"JSON")
    return header + compact + binary


def read_pair(folder):
    folder = Path(folder).resolve(strict=True)
    pair = {view: read_snapshot(folder, view) for view in VIEWS}
    a, b = pair.values()
    if a.recipe != b.recipe or a.lighting != b.lighting:
        raise ValueError("The portrait and full-body exports belong to different looks.")
    return pair


def convert(point, quarter):
    # Changing handedness puts glTF Y on Unreal Z. Interchange can rotate the result about Z.
    x, up, z = point
    a, b = ((x, z), (-z, x), (-x, -z), (z, -x))[quarter]
    return a * 100, b * 100, up * 100


def match_axes(source_bounds, imported_bounds, preferred=None):
    low, high = source_bounds
    errors = []
    for quarter in range(4):
        a, b = convert(low, quarter), convert(high, quarter)
        possible = (tuple(map(min, a, b)), tuple(map(max, a, b)))
        errors.append(max(abs(n - m) for row, other in zip(possible, imported_bounds) for n, m in zip(row, other)))
    winner = errors.index(min(errors))
    # A circular plinth can make all four loadout bounds identical. Use the face as a landmark.
    if preferred is not None and errors[preferred] <= errors[winner] + .01:
        winner = preferred
    if errors[winner] > .5:
        raise ValueError("Imported bounds differ from the source geometry by more than half a centimetre.")
    return winner


def live_revision(directory, manifest):
    """Only the two fixed files from an atomically published revision may enter the live studio."""
    revision = manifest["revision"]
    if type(revision) is not int or revision < 1 or revision > 2**53:
        raise ValueError("Invalid live revision.")
    if any(manifest.get(name) != name + ".glb" for name in VIEWS) or manifest.get("lighting") not in LIGHTS:
        raise ValueError("Invalid live manifest.")
    folder = (directory / str(revision)).resolve(strict=True)
    if folder.parent != directory:
        raise ValueError("Live revision is outside the studio session.")
    pair = read_pair(folder)
    if pair["portrait"].lighting != manifest["lighting"]:
        raise ValueError("Character lighting does not match the live manifest.")
    return pair


def camera_offset(quarter, pitch, yaw=-19):
    turn = radians(yaw)
    return convert((-sin(turn) * cos(pitch), sin(pitch), cos(turn) * cos(pitch)), quarter)


def reviewed_png(data, size, samples=None):
    """Check a complete, non-flat editor capture and remove optional textual metadata."""
    signature = b"\x89PNG\r\n\x1a\n"
    if not data.startswith(signature) or len(data) > size * size * 10 + 8192:
        raise ValueError("Unexpected native capture format or size.")
    clean, compressed = bytearray(signature), bytearray()
    offset = len(signature)
    channels = 0
    kind = None
    while offset + 12 <= len(data):
        length, kind = struct.unpack_from(">I4s", data, offset)
        end = offset + length + 12
        if end > len(data):
            raise ValueError("Incomplete native capture.")
        body = data[offset + 8:end - 4]
        if zlib.crc32(kind + body) != struct.unpack_from(">I", data, end - 4)[0]:
            raise ValueError("Native capture checksum failed.")
        if kind == b"IHDR":
            w, h, depth, color, method, filter_method, interlace = struct.unpack(">IIBBBBB", body)
            if (offset != 8 or (w, h) != (size, size) or depth not in (8,16)
                    or color not in (2,6) or method or filter_method or interlace):
                raise ValueError("Unexpected native capture dimensions or pixel format.")
            step = depth // 8
            channels = (3 if color == 2 else 4) * step
        elif kind == b"IDAT":
            compressed.extend(body)
        if kind in (b"IHDR", b"IDAT", b"IEND", b"sRGB", b"gAMA", b"cHRM"):
            clean.extend(data[offset:end])
        offset = end
        if kind == b"IEND" and length:
            raise ValueError("Invalid native capture end marker.")
        if kind == b"IEND":
            break
    if not channels or kind != b"IEND" or offset != len(data):
        raise ValueError("Native capture did not finish writing.")
    width = size * channels
    decoder = zlib.decompressobj()
    expected = (width + 1) * size
    rows = decoder.decompress(compressed, expected + 1)
    if len(rows) != expected or not decoder.eof or any(mode > 4 for mode in rows[::width + 1]):
        raise ValueError("Incomplete native capture pixels.")
    previous = bytearray(width)
    colors = set()
    detailed = False
    for y in range(size):
        index = y * (width + 1)
        filter_id = rows[index]
        row = bytearray(rows[index + 1:index + width + 1])
        for i in range(width) if filter_id else ():
            a = row[i - channels] if i >= channels else 0
            b = previous[i]
            if filter_id == 1:
                predictor = a
            elif filter_id == 2:
                predictor = b
            elif filter_id == 3:
                predictor = (a + b) // 2
            else:
                c = previous[i - channels] if i >= channels else 0
                p = a + b - c
                da, db, dc = abs(p - a), abs(p - b), abs(p - c)
                predictor = a if da <= db and da <= dc else b if db <= dc else c
            row[i] = (row[i] + predictor) & 255
        if y % max(1, size // 32) == 0:
            for x in range(size // 6, 5 * size // 6, max(1, size // 32)):
                start = x * channels
                if samples is not None:
                    samples.append(tuple(row[start:start + 3 * step:step]))
                if color == 2 or row[start + 3 * step] > 63:
                    colors.add(bytes(row[start:start + 3 * step:step]))
        # A handful of distinct center pixels verifies the capture has actual rendered detail.
        if len(colors) > 12 and any(max(ch) - min(ch) >= 16 for ch in zip(*colors)):
            detailed = True
            if samples is None:
                return bytes(clean)
        previous = row
    if detailed:
        return bytes(clean)
    raise ValueError("Native capture has no visible detail.")
