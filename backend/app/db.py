"""SQLite access. Public endpoints open the database read-only."""
import sqlite3
from collections.abc import Iterator

from fastapi import HTTPException

from .config import DB_PATH, STATE_DB_PATH


def read_conn() -> Iterator[sqlite3.Connection]:
    """FastAPI dependency: a read-only connection per request."""
    if not DB_PATH.exists():
        raise HTTPException(503, "Database not built yet. Run the pipeline (docs/DATA_DICTIONARY.md).")
    con = sqlite3.connect(f"file:{DB_PATH.as_posix()}?mode=ro", uri=True, check_same_thread=False)
    con.row_factory = sqlite3.Row
    # People's reviews (state.db) are attached read-only as `st`, so alert status and counts include them.
    from .accounts import state_connect
    state_connect().close()  # creates state.db and its tables on first use
    con.execute("ATTACH DATABASE ? AS st", (f"file:{STATE_DB_PATH.as_posix()}?mode=ro",))
    try:
        yield con
    finally:
        con.close()


# An alert's current status: a reviewer's verdict if there is one, else the pipeline's NEEDS_HUMAN_CHECK.
REVIEW_JOIN = """LEFT JOIN st.alert_reviews r
    ON r.lake_id = a.lake_id AND r.year = a.year AND r.method = a.method AND r.kind = a.kind"""
STATUS = "COALESCE(r.status, a.status)"
