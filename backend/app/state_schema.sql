-- State database (data/state.db): people and their actions. Kept apart from app.db because the pipeline
-- rebuilds app.db from the source files, which must never wipe accounts, reviews, uploads or traces.
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
    user_id        INTEGER PRIMARY KEY AUTOINCREMENT,
    username       TEXT UNIQUE NOT NULL COLLATE NOCASE,
    password_hash  TEXT NOT NULL,                       -- argon2id, never the password
    role           TEXT NOT NULL CHECK (role IN ('admin', 'analyst', 'viewer')),
    active         INTEGER NOT NULL DEFAULT 1,
    created_at     TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
    token_hash  TEXT PRIMARY KEY,                       -- sha256 of the cookie value, never the token
    user_id     INTEGER NOT NULL REFERENCES users(user_id),
    created_at  TEXT NOT NULL,
    expires_at  TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS audit (
    audit_id  INTEGER PRIMARY KEY AUTOINCREMENT,
    at        TEXT NOT NULL,
    user_id   INTEGER,                                  -- NULL for anonymous (e.g. a failed login)
    username  TEXT,
    action    TEXT NOT NULL,
    target    TEXT,
    detail    TEXT                                      -- JSON; never passwords or tokens
);
CREATE INDEX IF NOT EXISTS idx_audit_at ON audit(at);

-- A person's verdict on an alert. Keyed by what the alert is about, not alert_id, because the pipeline
-- renumbers alerts when it rebuilds app.db.
CREATE TABLE IF NOT EXISTS alert_reviews (
    lake_id      TEXT NOT NULL,
    year         INTEGER NOT NULL,
    method       TEXT NOT NULL,
    kind         TEXT NOT NULL,
    status       TEXT NOT NULL CHECK (status IN ('NEEDS_HUMAN_CHECK', 'CONFIRMED', 'DISMISSED')),
    note         TEXT NOT NULL,
    evidence     TEXT,                                  -- e.g. a site visit, order number or link
    reviewed_by  TEXT NOT NULL,
    reviewed_at  TEXT NOT NULL,
    PRIMARY KEY (lake_id, year, method, kind)
);

-- Lake outlines uploaded by people. Always "user-supplied": shown apart from the verified OSM lakes and never
-- used in any measurement. Geometry is GeoJSON in EPSG:4326, already validated.
CREATE TABLE IF NOT EXISTS uploads (
    upload_id    INTEGER PRIMARY KEY,
    name         TEXT NOT NULL,
    filename     TEXT NOT NULL,
    geometry     TEXT NOT NULL,
    area_ha      REAL NOT NULL,
    uploaded_by  TEXT NOT NULL,
    uploaded_at  TEXT NOT NULL
);

-- Ground truth: open water traced by a person on one lake-scene image (10 m pixels of the lake window).
-- runs = run-length mask, row by row, alternating not-water / water, starting with not-water.
CREATE TABLE IF NOT EXISTS traces (
    lake_id     TEXT NOT NULL,
    date        TEXT NOT NULL,
    width       INTEGER NOT NULL,
    height      INTEGER NOT NULL,
    runs        TEXT NOT NULL,
    water_px    INTEGER NOT NULL,
    traced_by   TEXT NOT NULL,
    traced_at   TEXT NOT NULL,
    PRIMARY KEY (lake_id, date)
);

-- SMS Alert Centre, DEMO MODE ONLY (add-on B2). Numbers are fake (+91 00000 0000N, checked in app/sms.py);
-- no message is ever sent. Delivery status is simulated from the message's age, so it is not stored.
CREATE TABLE IF NOT EXISTS demo_contacts (
    contact_id  INTEGER PRIMARY KEY,
    name        TEXT NOT NULL,
    number      TEXT UNIQUE NOT NULL CHECK (number GLOB '+91 00000 0000[0-9]'),
    added_by    TEXT NOT NULL,
    added_at    TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS demo_messages (
    message_id    INTEGER PRIMARY KEY,
    contact_name  TEXT NOT NULL,
    number        TEXT NOT NULL CHECK (number GLOB '+91 00000 0000[0-9]'),
    kind          TEXT NOT NULL CHECK (kind IN ('alert', 'rain')),
    ref           TEXT NOT NULL,                        -- alert_id, or lake_id:date for rain
    text          TEXT NOT NULL,
    created_by    TEXT NOT NULL,
    created_at    TEXT NOT NULL
);

-- Telegram alerts: messages really sent to the owner's Telegram chat. No phone number or token is stored here
-- (those settings live in data/telegram.json, outside the database).
CREATE TABLE IF NOT EXISTS telegram_messages (
    message_id    INTEGER PRIMARY KEY,
    kind          TEXT NOT NULL CHECK (kind IN ('alert', 'rain', 'test')),
    ref           TEXT NOT NULL,                        -- alert_id, lake_id:date for rain, '-' for a test
    text          TEXT NOT NULL,
    telegram_id   INTEGER NOT NULL,                     -- Telegram's message_id
    sent_by       TEXT NOT NULL,
    sent_at       TEXT NOT NULL
);
