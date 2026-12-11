"""The small shapefile reader used to build the intro's boundary file."""
import struct
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from shapefile_lite import read_dbf, read_polygons  # noqa: E402


def _write_square(tmp: Path):
    pts = [(0.0, 0.0), (0.0, 1.0), (1.0, 1.0), (1.0, 0.0), (0.0, 0.0)]
    content = struct.pack("<i4d", 5, 0, 0, 1, 1) + struct.pack("<ii", 1, len(pts)) + struct.pack("<i", 0)
    content += b"".join(struct.pack("<2d", *p) for p in pts)
    record = struct.pack(">ii", 1, len(content) // 2) + content
    header = struct.pack(">i5ii", 9994, 0, 0, 0, 0, 0, (100 + len(record)) // 2) + struct.pack("<ii4d4d", 1000, 5, 0, 0, 1, 1, 0, 0, 0, 0)
    (tmp / "sq.shp").write_bytes(header + record)
    fields = struct.pack("<11scIBB14x", b"name", b"C", 0, 12, 0)
    dbf_header = struct.pack("<BBBBIHH20x", 3, 126, 1, 1, 1, 32 + 32 + 1, 1 + 12) + fields + b"\r"
    (tmp / "sq.dbf").write_bytes(dbf_header + b" " + b"Karnataka\0\0\0" + b"\x1a")


def test_reads_polygon_rings_and_strips_padding(tmp_path):
    _write_square(tmp_path)
    (rings,) = read_polygons(tmp_path / "sq.shp")
    assert rings == [[(0.0, 0.0), (0.0, 1.0), (1.0, 1.0), (1.0, 0.0), (0.0, 0.0)]]
    assert read_dbf(tmp_path / "sq.dbf") == [{"name": "Karnataka"}]
