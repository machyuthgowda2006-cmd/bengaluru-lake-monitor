-- Application database (SQLite). Built only from real files by pipeline/build_db.py.
-- Column names mirror sql/postgis_schema.sql in the supplied project so a PostGIS move stays simple.
PRAGMA foreign_keys = ON;

CREATE TABLE lakes (
    lake_id       TEXT PRIMARY KEY,          -- slug, e.g. 'bellandur'
    name          TEXT UNIQUE NOT NULL,
    mapped_ha     REAL NOT NULL,             -- area of the OSM outline in 10 m pixels
    centroid_lat  REAL NOT NULL,
    centroid_lon  REAL NOT NULL,
    geometry      TEXT NOT NULL,             -- GeoJSON, EPSG:4326
    window_json   TEXT NOT NULL,             -- image window: crs, bounds, size, normalised outline
    has_v1        INTEGER NOT NULL DEFAULT 0,
    source        TEXT NOT NULL              -- 'OpenStreetMap (ODbL)' or 'user-supplied'
);

CREATE TABLE scenes (
    scene_id       TEXT PRIMARY KEY,         -- Sentinel-2 L2A id
    date           TEXT NOT NULL,
    year           INTEGER NOT NULL,
    offset_removed INTEGER,                  -- +1000 DN offset (baseline 04.00) detected and removed
    product        TEXT NOT NULL             -- 'v2 study area' or 'v1 lake window'
);

CREATE TABLE observations (                  -- one lake x one scene x one method
    lake_id       TEXT NOT NULL REFERENCES lakes(lake_id),
    scene_id      TEXT NOT NULL REFERENCES scenes(scene_id),
    date          TEXT NOT NULL,
    year          INTEGER NOT NULL,
    method        TEXT NOT NULL,             -- 'unet_v2' | 'rules_v1'
    mapped_ha     REAL NOT NULL,
    cloud_pct     REAL,
    skipped       INTEGER NOT NULL DEFAULT 0,
    water_ha      REAL, vegetation_ha REAL, built_ha REAL, dry_ha REAL,  -- built_ha NULL for rules_v1
    PRIMARY KEY (lake_id, scene_id, method)
);
CREATE INDEX idx_obs_lake_year ON observations(lake_id, year);

CREATE TABLE yearly (                        -- what the app charts
    lake_id    TEXT NOT NULL REFERENCES lakes(lake_id),
    year       INTEGER NOT NULL,
    method     TEXT NOT NULL,
    scenes     INTEGER NOT NULL,
    water_ha REAL, water_spread REAL, vegetation_ha REAL, vegetation_spread REAL,
    built_ha REAL, built_spread REAL, dry_ha REAL, dry_spread REAL,
    PRIMARY KEY (lake_id, year, method)
);

CREATE TABLE alerts (
    alert_id         INTEGER PRIMARY KEY AUTOINCREMENT,
    lake_id          TEXT NOT NULL REFERENCES lakes(lake_id),
    year             INTEGER NOT NULL,
    date             TEXT,
    method           TEXT NOT NULL,
    kind             TEXT NOT NULL,
    value            REAL,
    message          TEXT NOT NULL,
    evidence_json    TEXT NOT NULL,
    confidence       TEXT NOT NULL,          -- low | medium | high (rule in pipeline/lakewatch/alerts.py)
    confidence_note  TEXT NOT NULL,
    status           TEXT NOT NULL DEFAULT 'NEEDS_HUMAN_CHECK',  -- | CONFIRMED | DISMISSED
    review_note      TEXT,
    reviewed_by      TEXT,
    reviewed_at      TEXT
);

CREATE TABLE facts (                         -- headline figures, each with the file it came from
    key          TEXT PRIMARY KEY,
    value_json   TEXT NOT NULL,
    source_file  TEXT NOT NULL
);
