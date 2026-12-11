"""Minimal reader for ESRI shapefiles (Polygon/PolygonZ) and their .dbf attributes. Enough for Natural Earth
boundary files, without adding a GIS dependency. Spec: ESRI Shapefile Technical Description (1998), dBASE III."""
from __future__ import annotations

import struct
from pathlib import Path


def read_dbf(path: Path) -> list[dict]:
    data = path.read_bytes()
    n_records, header_len, record_len = struct.unpack("<IHH", data[4:12])
    fields, pos = [], 32
    while data[pos] != 0x0D:
        name = data[pos:pos + 11].split(b"\0", 1)[0].decode("ascii")
        fields.append((name, chr(data[pos + 11]), data[pos + 16]))
        pos += 32
    rows = []
    for i in range(n_records):
        rec = data[header_len + i * record_len: header_len + (i + 1) * record_len]
        off, row = 1, {}  # first byte: deletion flag
        for name, kind, length in fields:
            raw = rec[off:off + length].decode("utf-8", errors="replace").strip("\0 ")
            off += length
            row[name] = (float(raw) if raw else None) if kind in "NF" else raw
        rows.append(row)
    return rows


def read_polygons(path: Path) -> list[list[list[tuple[float, float]]]]:
    """Each record as a list of rings (lists of (x, y)); outer and hole rings are not separated."""
    data = path.read_bytes()
    pos, out = 100, []
    while pos < len(data):
        _, length = struct.unpack(">ii", data[pos:pos + 8])
        content = data[pos + 8: pos + 8 + length * 2]
        pos += 8 + length * 2
        shape_type = struct.unpack("<i", content[:4])[0]
        if shape_type == 0:
            out.append([])
            continue
        if shape_type not in (5, 15, 25):
            raise ValueError(f"not a polygon shapefile (type {shape_type})")
        n_parts, n_points = struct.unpack("<ii", content[36:44])
        parts = list(struct.unpack(f"<{n_parts}i", content[44:44 + 4 * n_parts])) + [n_points]
        pts_at = 44 + 4 * n_parts
        xy = struct.unpack(f"<{2 * n_points}d", content[pts_at:pts_at + 16 * n_points])
        out.append([[(xy[2 * k], xy[2 * k + 1]) for k in range(parts[j], parts[j + 1])] for j in range(n_parts)])
    return out
