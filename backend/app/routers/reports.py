"""Reports: CSV, GeoJSON and PDF downloads. Every value comes from the database (app.db, plus reviews from
state.db); nothing is computed here that the pages do not show. PDFs are drawn with matplotlib."""
import csv
import io
import json
import sqlite3
import textwrap
from datetime import UTC, datetime

import matplotlib

matplotlib.use("Agg")  # no screen: render to files only
import matplotlib.pyplot as plt  # noqa: E402
from fastapi import APIRouter, Depends, HTTPException  # noqa: E402
from fastapi.responses import Response  # noqa: E402
from matplotlib.backends.backend_pdf import PdfPages  # noqa: E402

from ..db import REVIEW_JOIN, STATUS, read_conn  # noqa: E402
from ..schemas import Method  # noqa: E402

router = APIRouter(prefix="/reports", tags=["reports"])

TITLE = "Bengaluru Lake Monitoring"
CAVEAT = ("Alerts are leads to check on the ground, not proof of encroachment. A dry or drained bed can mean "
          "desilting or restoration. Areas are counted in 10 m Sentinel-2 pixels (1 pixel = 0.01 ha) inside "
          "OpenStreetMap outlines, dry season (January-March) only.")
SOURCES = ("Contains modified Copernicus Sentinel data 2017-2025 (Sentinel-2 L2A via Earth Search, Element 84). "
           "Lake outlines (c) OpenStreetMap contributors, ODbL.")
CLASSES = [("water_ha", "Water", "#2f7de1"), ("vegetation_ha", "Vegetation", "#4cae4f"),
           ("built_ha", "Built-up", "#b8a48c"), ("dry_ha", "Dry ground", "#e07b39")]

# Same plain-language labels as the app (frontend/src/lib/labels.ts).
METHOD = {"unet_v2": "U-Net (v2)", "rules_v1": "Rules (v1)"}
KIND = {"OPEN_WATER_DROP": "Open water dropped", "DRY_BED": "Dry lake bed", "WEED_COVER": "Weed cover",
        "DRY_OR_BUILT_INSIDE": "Dry or built-up ground inside the outline"}
STATUS_TEXT = {"NEEDS_HUMAN_CHECK": "Needs a ground check", "CONFIRMED": "Confirmed by a reviewer",
               "DISMISSED": "Dismissed after review"}

_ALERTS_SQL = f"""SELECT a.alert_id, a.lake_id, l.name, a.year, a.method, a.kind, a.value, a.confidence,
    {STATUS} AS status, a.message, r.note AS review_note, r.evidence AS review_evidence, r.reviewed_by, r.reviewed_at
    FROM alerts a JOIN lakes l USING (lake_id) {REVIEW_JOIN}"""


def _stamp() -> str:
    return datetime.now(UTC).strftime("%Y-%m-%d %H:%M UTC")


def _cell(v):
    """Neutralise spreadsheet formulas: a text cell starting with = + - @ is prefixed with '."""
    if isinstance(v, str) and v[:1] in ("=", "+", "-", "@", "\t", "\r"):
        return "'" + v
    return v


def _csv(name: str, header: list[str], rows, note: str) -> Response:
    buf = io.StringIO()
    w = csv.writer(buf)
    w.writerow([f"# {TITLE}. {note} Generated {_stamp()}."])
    w.writerow(header)
    for r in rows:
        w.writerow([_cell(r[k]) for k in header])
    return Response(buf.getvalue(), media_type="text/csv; charset=utf-8",
                    headers={"Content-Disposition": f'attachment; filename="{name}"'})


def _pdf(name: str, pages) -> Response:
    buf = io.BytesIO()
    with PdfPages(buf, metadata={"Title": TITLE, "Creator": TITLE}) as pdf:
        for fig in pages:
            pdf.savefig(fig)
            plt.close(fig)
    return Response(buf.getvalue(), media_type="application/pdf",
                    headers={"Content-Disposition": f'attachment; filename="{name}"'})


# ---- CSV and GeoJSON -------------------------------------------------------------------------------------

@router.get("/yearly.csv")
def yearly_csv(method: Method = "unet_v2", con: sqlite3.Connection = Depends(read_conn)):
    header = ["lake_id", "name", "mapped_ha", "year", "method", "scenes", "water_ha", "water_spread",
              "vegetation_ha", "vegetation_spread", "built_ha", "built_spread", "dry_ha", "dry_spread"]
    rows = con.execute("""SELECT y.*, l.name, l.mapped_ha FROM yearly y JOIN lakes l USING (lake_id)
                          WHERE y.method = ? ORDER BY l.name, y.year""", (method,))
    return _csv(f"lakes_yearly_{method}.csv", header, rows,
                "Hectares per lake and year: mean of the year's clear scenes; spread = max - min.")


@router.get("/alerts.csv")
def alerts_csv(con: sqlite3.Connection = Depends(read_conn)):
    header = ["alert_id", "lake_id", "name", "year", "method", "kind", "value", "confidence", "status",
              "message", "review_note", "review_evidence", "reviewed_by", "reviewed_at"]
    return _csv("alerts.csv", header, con.execute(_ALERTS_SQL + " ORDER BY l.name, a.year, a.method"),
                "Alerts are leads to verify, not proof.")


@router.get("/lakes.geojson")
def lakes_geojson(con: sqlite3.Connection = Depends(read_conn)):
    rows = con.execute(f"""SELECT l.*,
        (SELECT water_ha FROM yearly y WHERE y.lake_id = l.lake_id AND y.method = 'unet_v2'
         ORDER BY y.year DESC LIMIT 1) AS latest_water_ha,
        (SELECT max(year) FROM yearly y WHERE y.lake_id = l.lake_id AND y.method = 'unet_v2') AS latest_year,
        (SELECT count(*) FROM alerts a {REVIEW_JOIN} WHERE a.lake_id = l.lake_id
           AND {STATUS} = 'NEEDS_HUMAN_CHECK') AS open_alerts
        FROM lakes l ORDER BY l.name""")
    features = [{
        "type": "Feature",
        "geometry": json.loads(r["geometry"]),
        "properties": {k: r[k] for k in ("lake_id", "name", "mapped_ha", "source", "latest_year",
                                         "latest_water_ha", "open_alerts")},
    } for r in rows]
    body = {"type": "FeatureCollection", "name": "bengaluru_lakes", "attribution": SOURCES, "features": features}
    return Response(json.dumps(body), media_type="application/geo+json",
                    headers={"Content-Disposition": 'attachment; filename="bengaluru_lakes.geojson"'})


# ---- PDF -----------------------------------------------------------------------------------------------

def _page(title: str, subtitle: str):
    fig = plt.figure(figsize=(8.27, 11.69))  # A4 portrait
    fig.text(0.07, 0.955, TITLE.upper(), fontsize=8, color="#555", weight="bold")
    fig.text(0.07, 0.925, title, fontsize=18, weight="bold")
    fig.text(0.07, 0.905, subtitle, fontsize=9, color="#555")
    footer = textwrap.wrap(f"Generated {_stamp()} from the project database. {SOURCES}", 150)
    fig.text(0.07, 0.04, "\n".join(footer), fontsize=6, color="#555", va="top")
    return fig


def _paragraph(fig, y: float, text: str, size: float = 8.5, width: int = 110) -> float:
    """Wrapped text from y down; keeps the text's own line breaks. Returns the y below it."""
    lines = [w for part in text.split("\n") for w in (textwrap.wrap(part, width) or [""])]
    fig.text(0.07, y, "\n".join(lines), fontsize=size, va="top", linespacing=1.4)
    return y - len(lines) * size * 1.4 / 842 - 0.012  # A4 is 842 pt tall


def _table(fig, rect, header, rows, col_widths=None):
    ax = fig.add_axes(rect)
    ax.axis("off")
    if not rows:
        ax.text(0, 1, "No rows.", va="top", fontsize=8)
        return
    t = ax.table(cellText=rows, colLabels=header, loc="upper left", cellLoc="left", colLoc="left",
                 colWidths=col_widths)
    t.auto_set_font_size(False)
    t.set_fontsize(7)
    t.scale(1, 1.25)
    for (row, _), cell in t.get_celld().items():
        cell.set_edgecolor("#ccc")
        if row == 0:
            cell.set_text_props(weight="bold")
            cell.set_facecolor("#eef3f7")


def _text_pages(title: str, subtitle: str, intro: str | None, items: list[str], empty: str) -> list:
    """Paragraph pages that continue onto a new page instead of dropping what does not fit."""
    pages, fig = [], _page(title, subtitle)
    y = _paragraph(fig, 0.885, intro) if intro else 0.885
    for i, text in enumerate(items):
        needed = (text.count("\n") + 1 + len(text) // 110) * 8 * 1.4 / 842 + 0.02
        if y - needed < 0.08:
            pages.append(fig)
            fig, y = _page(title, f"{subtitle} (continued)"), 0.885
        y = _paragraph(fig, y, text, size=8) - 0.01
    if not items:
        _paragraph(fig, y, empty)
    pages.append(fig)
    return pages


def _fmt(v, digits=1):
    return "-" if v is None else f"{v:.{digits}f}"


def _stacked(ax, rows):
    years = [r["year"] for r in rows]
    bottom = [0.0] * len(rows)
    for key, label, colour in CLASSES:
        vals = [r[key] or 0 for r in rows]
        ax.bar(years, vals, bottom=bottom, color=colour, label=label, width=0.7)
        bottom = [b + v for b, v in zip(bottom, vals)]
    ax.set_ylabel("hectares inside the outline")
    ax.set_xticks(years)
    ax.tick_params(labelsize=7)
    ax.legend(fontsize=7, ncol=4, loc="upper left", bbox_to_anchor=(0, 1.13), frameon=False)
    ax.spines[["top", "right"]].set_visible(False)


@router.get("/lake/{lake_id}.pdf")
def lake_pdf(lake_id: str, con: sqlite3.Connection = Depends(read_conn)):
    lake = con.execute("SELECT * FROM lakes WHERE lake_id = ?", (lake_id,)).fetchone()
    if lake is None:
        raise HTTPException(404, f"Unknown lake '{lake_id}'")
    years = con.execute("SELECT * FROM yearly WHERE lake_id = ? AND method = 'unet_v2' ORDER BY year",
                        (lake_id,)).fetchall()
    alerts = con.execute(_ALERTS_SQL + " WHERE a.lake_id = ? ORDER BY a.year, a.method", (lake_id,)).fetchall()

    fig = _page(f"{lake['name']} lake", f"Mapped area {lake['mapped_ha']:.1f} ha  |  outline: {lake['source']}  |  "
                                       f"U-Net (v2), {years[0]['year'] if years else '-'}-{years[-1]['year'] if years else '-'}")
    y = _paragraph(fig, 0.885, CAVEAT)
    ax = fig.add_axes([0.1, y - 0.3, 0.84, 0.26])
    if years:
        _stacked(ax, years)
    else:
        ax.axis("off")
        ax.text(0, 0.5, "No clear scenes for this lake.", fontsize=9)
    _table(fig, [0.07, 0.07, 0.86, y - 0.4],
           ["Year", "Scenes", "Water ha", "Vegetation ha", "Built-up ha", "Dry ha", "Water spread"],
           [[r["year"], r["scenes"], _fmt(r["water_ha"]), _fmt(r["vegetation_ha"]), _fmt(r["built_ha"]),
             _fmt(r["dry_ha"]), _fmt(r["water_spread"])] for r in years])
    pages = [fig]

    items = []
    for a in alerts:
        text = (f"{a['year']}  |  {KIND.get(a['kind'], a['kind'])}  |  {METHOD[a['method']]}  |  "
                f"{a['confidence']} confidence  |  {STATUS_TEXT.get(a['status'], a['status'])}\n{a['message']}")
        if a["reviewed_by"]:
            text += f"\nReview by {a['reviewed_by']} ({(a['reviewed_at'] or '')[:10]}): {a['review_note']}"
            if a["review_evidence"]:
                text += f" Evidence: {a['review_evidence']}"
        items.append(text)
    pages += _text_pages(f"{lake['name']}: alerts", f"{len(alerts)} alert(s), U-Net (v2) and rules (v1)",
                         "Status shows a reviewer's verdict where one exists; otherwise the alert still needs a "
                         "ground check.", items, "No alerts for this lake.")
    return _pdf(f"{lake_id}_report.pdf", pages)


@router.get("/city.pdf")
def city_pdf(con: sqlite3.Connection = Depends(read_conn)):
    latest = con.execute("""SELECT l.name, l.mapped_ha, y.* FROM lakes l JOIN yearly y USING (lake_id)
        WHERE y.method = 'unet_v2' AND y.year = (SELECT max(year) FROM yearly WHERE lake_id = l.lake_id
                                                 AND method = 'unet_v2')
        ORDER BY l.mapped_ha DESC""").fetchall()
    counts = con.execute(f"""SELECT a.method, {STATUS} AS status, count(*) AS n FROM alerts a {REVIEW_JOIN}
                             GROUP BY a.method, {STATUS}""").fetchall()
    alerts = con.execute(_ALERTS_SQL + " WHERE a.method = 'unet_v2' ORDER BY l.name, a.year").fetchall()
    n_lakes = con.execute("SELECT count(*) FROM lakes").fetchone()[0]

    fig = _page("City summary", f"{n_lakes} lakes  |  latest clear year per lake  |  U-Net (v2)")
    y = _paragraph(fig, 0.885, CAVEAT)
    summary = "; ".join(f"{METHOD[c['method']]}, {STATUS_TEXT.get(c['status'], c['status']).lower()}: {c['n']}"
                        for c in counts) or "no alerts"
    y = _paragraph(fig, y, f"Alerts by method and status: {summary}.")
    _table(fig, [0.07, 0.38, 0.86, y - 0.4],
           ["Lake", "Mapped ha", "Year", "Water ha", "Vegetation ha", "Built-up ha", "Dry ha"],
           [[r["name"], _fmt(r["mapped_ha"]), r["year"], _fmt(r["water_ha"]), _fmt(r["vegetation_ha"]),
             _fmt(r["built_ha"]), _fmt(r["dry_ha"])] for r in latest],
           col_widths=[0.24, 0.12, 0.08, 0.12, 0.15, 0.14, 0.12])
    ax = fig.add_axes([0.25, 0.08, 0.68, 0.26])
    names = [r["name"] for r in latest][::-1]
    shares = [(r["water_ha"] or 0) / r["mapped_ha"] * 100 for r in latest][::-1]
    ax.barh(names, shares, color="#2f7de1")
    ax.set_xlabel("open water, % of mapped outline (latest year)")
    ax.tick_params(labelsize=7)
    ax.spines[["top", "right"]].set_visible(False)
    pages = [fig]

    pages += _text_pages("U-Net alerts", f"{len(alerts)} alert(s)", None,
                         [f"{a['name']} {a['year']}  |  {KIND.get(a['kind'], a['kind'])}  |  {a['confidence']} "
                          f"confidence  |  {STATUS_TEXT.get(a['status'], a['status'])}\n{a['message']}"
                          for a in alerts], "No U-Net alerts.")
    return _pdf("bengaluru_lakes_city_report.pdf", pages)
