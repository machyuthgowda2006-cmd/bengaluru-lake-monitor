"""Uploads: lake outlines as GeoJSON from analysts. Checked strictly (size, type, shape, place) and stored in
state.db as user-supplied, apart from the verified lakes. Files are parsed as JSON only, never executed or
kept on disk."""
import json
import sqlite3

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from pyproj import Transformer
import shapely
from shapely.geometry import MultiPolygon, Polygon, mapping, shape
from shapely.validation import explain_validity

from ..accounts import audit, now, require_app_header, require_role, state_conn

router = APIRouter(prefix="/uploads", tags=["uploads"])

MAX_BYTES = 1024 * 1024           # 1 MB is far more than any lake outline needs
MAX_VERTICES = 20_000
MAX_AREA_HA = 1_000               # the largest lake in the study area (Bellandur) maps to ~315 ha
STUDY_AREA = (77.54, 12.88, 77.80, 13.08)   # lon/lat box the satellite scenes cover (pipeline AOI_LL)
EXTENSIONS = (".geojson", ".json")
SOURCE = "user-supplied"
_LL_TO_UTM = Transformer.from_crs("EPSG:4326", "EPSG:32643", always_xy=True)  # the scenes' UTM 43N


def _to_utm(geom):
    return shapely.transform(geom, lambda x, y: _LL_TO_UTM.transform(x, y), interleaved=False)


def _refuse(reason: str, code: int = 422):
    raise HTTPException(code, reason)


def _polygon(doc) -> Polygon | MultiPolygon:
    """The one (Multi)Polygon in a GeoJSON geometry, Feature or FeatureCollection."""
    if not isinstance(doc, dict):
        _refuse("The file is not a GeoJSON object.")
    kind = doc.get("type")
    if kind == "FeatureCollection":
        feats = doc.get("features") or []
        if len(feats) != 1:
            _refuse(f"Upload one lake per file: this file has {len(feats)} features.")
        return _polygon(feats[0])
    if kind == "Feature":
        return _polygon(doc.get("geometry"))
    if kind not in ("Polygon", "MultiPolygon"):
        _refuse(f"The outline must be a Polygon or MultiPolygon, not {kind or 'missing'}.")
    try:
        geom = shape(doc)
    except Exception as e:  # shapely raises several types for malformed coordinates
        _refuse(f"The coordinates could not be read: {e}.")
    return geom


def _rings_utm(geom) -> list[list[list[float]]]:
    polys = geom.geoms if isinstance(geom, MultiPolygon) else [geom]
    utm = [_to_utm(p) for p in polys]
    return [[[round(x, 1), round(y, 1)] for x, y in p.exterior.coords] for p in utm]


def _public(row: sqlite3.Row) -> dict:
    geom = shape(json.loads(row["geometry"]))
    return {"upload_id": row["upload_id"], "name": row["name"], "filename": row["filename"],
            "area_ha": row["area_ha"], "uploaded_by": row["uploaded_by"], "uploaded_at": row["uploaded_at"],
            "source": SOURCE, "geometry": json.loads(row["geometry"]), "rings_utm": _rings_utm(geom)}


@router.get("")
def list_uploads(con: sqlite3.Connection = Depends(state_conn)):
    return [_public(r) for r in con.execute("SELECT * FROM uploads ORDER BY uploaded_at DESC, upload_id DESC")]


@router.post("", status_code=201, dependencies=[Depends(require_app_header)])
async def upload_outline(name: str = Form(min_length=2, max_length=80), file: UploadFile = File(),
                         user: sqlite3.Row = Depends(require_role("analyst")),
                         con: sqlite3.Connection = Depends(state_conn)):
    filename = (file.filename or "").rsplit("/", 1)[-1].rsplit("\\", 1)[-1][:120]
    if not filename.lower().endswith(EXTENSIONS):
        _refuse("Only .geojson or .json files are accepted.")
    raw = await file.read(MAX_BYTES + 1)
    if len(raw) > MAX_BYTES:
        _refuse("The file is larger than 1 MB.", 413)
    try:
        doc = json.loads(raw.decode("utf-8"))
    except (UnicodeDecodeError, json.JSONDecodeError):
        _refuse("The file is not valid JSON (UTF-8).")

    geom = _polygon(doc)
    if geom.is_empty or not geom.is_valid:
        _refuse(f"The outline is not a valid shape: {explain_validity(geom)}.")
    geom = shapely.force_2d(geom)
    n = sum(len(p.exterior.coords) for p in (geom.geoms if isinstance(geom, MultiPolygon) else [geom]))
    if n > MAX_VERTICES:
        _refuse(f"The outline has {n} points; the limit is {MAX_VERTICES}.")
    x0, y0, x1, y1 = geom.bounds
    if not (STUDY_AREA[0] <= x0 and x1 <= STUDY_AREA[2] and STUDY_AREA[1] <= y0 and y1 <= STUDY_AREA[3]):
        _refuse("The outline is outside the study area (longitude 77.54–77.80, latitude 12.88–13.08, "
                "WGS 84 degrees).")
    area_ha = round(_to_utm(geom).area / 10_000, 2)
    if area_ha > MAX_AREA_HA:
        _refuse(f"The outline covers {area_ha:,.0f} ha, more than any lake here; check the file.")

    cur = con.execute(
        "INSERT INTO uploads (name, filename, geometry, area_ha, uploaded_by, uploaded_at) VALUES (?,?,?,?,?,?)",
        (name.strip(), filename, json.dumps(mapping(geom)), area_ha, user["username"], now()))
    audit(con, "upload", user, target=name.strip(), filename=filename, area_ha=area_ha)
    return _public(con.execute("SELECT * FROM uploads WHERE upload_id = ?", (cur.lastrowid,)).fetchone())


@router.delete("/{upload_id}", dependencies=[Depends(require_app_header)])
def delete_upload(upload_id: int, user: sqlite3.Row = Depends(require_role("analyst")),
                  con: sqlite3.Connection = Depends(state_conn)):
    row = con.execute("SELECT * FROM uploads WHERE upload_id = ?", (upload_id,)).fetchone()
    if row is None:
        raise HTTPException(404, f"Unknown upload {upload_id}")
    if row["uploaded_by"] != user["username"] and user["role"] != "admin":
        raise HTTPException(403, "Only the uploader or an admin can delete this outline.")
    con.execute("DELETE FROM uploads WHERE upload_id = ?", (upload_id,))
    audit(con, "upload_delete", user, target=row["name"])
    return {"deleted": upload_id}
