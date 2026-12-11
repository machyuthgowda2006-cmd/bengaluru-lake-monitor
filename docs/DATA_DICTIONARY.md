# Data dictionary

## Pipeline (run in order)
```
python pipeline/fetch_dataset.py   # internet, free: v2 study-area scenes -> data/big/ (+ WorldCover labels)
python pipeline/export_web.py      # U-Net (GPU if present) + v1 rules -> data/web/, data/derived/
python pipeline/build_db.py        # -> data/app.db
python pipeline/verify_data.py     # must print PASSED
```

## Class codes (all class PNGs)
| Code | Meaning | Notes |
|---|---|---|
| 0 | open water | |
| 1 | vegetation | trees, grass, **floating weeds** on lakes |
| 2 | built-up | v2 only |
| 3 | dry / bare | v1: "dry or built" (no separate built class) |
| 254 | cloud / shadow | SCL codes 0,1,3,8,9,10 |
| 255 | no data | |

## data/web/
| Path | Content |
|---|---|
| `lakes.json` | 16 lakes: `id`, `name`, `mapped_ha`, `centroid [lat,lon]`, `geometry` (GeoJSON WGS84), `window` {crs EPSG:32643, `utm_bounds`, `bounds_ll`, `width`, `height` (10 m px), `image_scale` 2}, `outline_norm` (rings, 0–1 in image x/y, y down), `has_v1` |
| `scenes.json` | v2 scenes: `scene`, `date`, `offset_removed` |
| `lakes/<id>/<date>_rgb.jpg` | true colour of the lake window, TCI-style stretch (reflectance 0–0.2 → 0–255), 2× bicubic |
| `lakes/<id>/<date>_class.png` | U-Net class codes, native 10 m (1 px = 0.01 ha) |
| `lakes/<id>/v1/<year>_rgb.jpg`, `<year>_class.png`, `mask.png` | v1 windows (5 lakes): ESA TCI image, rules class codes, outline mask |
| `city/<year>_rgb.jpg`, `<year>_class.png`, `meta.json` | whole study area (~28 × 22 km) for the clearest scene of each year |

## data/derived/
`v2_scene_rows.csv`, `v1_rows.csv` (recomputed measurements), `verification.json` (check result).
`weather_forecast.json` (B1): the last Open-Meteo forecast. `fetched_at` (UTC), `source`, `source_url`, `licence`,
`timezone` (Asia/Kolkata), `lakes[]` with `lake_id`, `name`, `grid_lat`/`grid_lon` (the model grid point used) and
`days[]` of `date`, `rain_mm` (calendar-day total, mm), `chance_pct` (highest hourly chance of rain). Written only by a
refresh; replaced atomically.

## data/state.db: SMS demo tables (B2)
`demo_contacts` (name, number, added_by, added_at) and `demo_messages` (contact_name, number, kind alert/rain, ref,
text, created_by, created_at). Both refuse any number that is not `+91 00000 0000N` (CHECK constraint). Delivery
status is not stored: it is simulated from the message's age (queued < 2 s, sent < 5 s, then delivered; numbers
ending in 0 fail).

`telegram_messages` (kind alert/rain/test, ref, text, telegram_id, sent_by, sent_at): messages really sent to the
owner's Telegram chat. No phone number or token is stored in the database.

## data/app.db
See `backend/app/schema.sql`. Methods: `unet_v2` (headline, 16 lakes, 2 scenes/year averaged, spread = max−min)
and `rules_v1` (comparison, 5 lakes, 1 scene/year). Areas in hectares, counted only inside the OSM outline and
only on cloud-free pixels. `facts` holds headline numbers with the source file of each.

## Alert confidence (rule, not a probability)
low: lake < 40 ha · high: the other independent method flagged the same lake within ±1 year · medium: otherwise.
