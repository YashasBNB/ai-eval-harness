"""SQLite storage for evaluation runs, their metrics and their case results."""

import json
import sqlite3
from collections.abc import Iterator
from contextlib import contextmanager
from pathlib import Path

from assistant.config import get_runs_dir

SCHEMA = """
CREATE TABLE IF NOT EXISTS runs (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    version      TEXT    NOT NULL,
    suite        TEXT    NOT NULL,
    timestamp    TEXT    NOT NULL,
    total_cases  INTEGER NOT NULL,
    passed_cases INTEGER NOT NULL,
    pass_rate    REAL    NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_runs_version ON runs (version, id);

CREATE TABLE IF NOT EXISTS run_metrics (
    run_id INTEGER NOT NULL REFERENCES runs (id) ON DELETE CASCADE,
    name   TEXT    NOT NULL,
    value  REAL    NOT NULL,
    PRIMARY KEY (run_id, name)
);

CREATE TABLE IF NOT EXISTS case_results (
    run_id    INTEGER NOT NULL REFERENCES runs (id) ON DELETE CASCADE,
    case_id   TEXT    NOT NULL,
    case_type TEXT    NOT NULL,
    passed    INTEGER NOT NULL,
    detail    TEXT    NOT NULL,
    PRIMARY KEY (run_id, case_id)
);
"""


def get_db_path() -> Path:
    return get_runs_dir() / "eval.db"


@contextmanager
def _connect() -> Iterator[sqlite3.Connection]:
    """Open the database, commit on success, roll back on error, always close."""
    path = get_db_path()
    path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(path)
    conn.row_factory = sqlite3.Row
    try:
        conn.execute("PRAGMA foreign_keys = ON")
        conn.executescript(SCHEMA)
        with conn:
            yield conn
    finally:
        conn.close()


def save_run(run: dict) -> int:
    """Store one run with its metrics and cases in a single transaction."""
    with _connect() as conn:
        cur = conn.execute(
            "INSERT INTO runs (version, suite, timestamp, total_cases, passed_cases, pass_rate)"
            " VALUES (:version, :suite, :timestamp, :total_cases, :passed_cases, :pass_rate)",
            run,
        )
        run_id = cur.lastrowid
        conn.executemany(
            "INSERT INTO run_metrics (run_id, name, value) VALUES (?, ?, ?)",
            [(run_id, name, value) for name, value in run["metrics"].items()],
        )
        conn.executemany(
            "INSERT INTO case_results (run_id, case_id, case_type, passed, detail)"
            " VALUES (?, ?, ?, ?, ?)",
            [
                (run_id, c["id"], c["case_type"], int(c["passed"]), json.dumps(c, ensure_ascii=False))
                for c in run["cases"]
            ],
        )
    return run_id


def _to_run(conn: sqlite3.Connection, row: sqlite3.Row) -> dict:
    run = dict(row)
    metrics = conn.execute(
        "SELECT name, value FROM run_metrics WHERE run_id = ? ORDER BY rowid", (row["id"],)
    )
    run["metrics"] = {m["name"]: m["value"] for m in metrics}
    return run


def list_latest_runs() -> list[dict]:
    """Return the newest run of each version, without its cases."""
    if not get_db_path().exists():
        return []
    with _connect() as conn:
        rows = conn.execute(
            "SELECT * FROM runs WHERE id IN (SELECT MAX(id) FROM runs GROUP BY version)"
            " ORDER BY version"
        ).fetchall()
        return [_to_run(conn, row) for row in rows]


def get_latest_run(version: str) -> dict | None:
    """Return the newest run of a version with all its cases, or None."""
    if not get_db_path().exists():
        return None
    with _connect() as conn:
        row = conn.execute(
            "SELECT * FROM runs WHERE version = ? ORDER BY id DESC LIMIT 1", (version,)
        ).fetchone()
        if row is None:
            return None
        run = _to_run(conn, row)
        cases = conn.execute(
            "SELECT detail FROM case_results WHERE run_id = ? ORDER BY rowid", (row["id"],)
        )
        run["cases"] = [json.loads(c["detail"]) for c in cases]
        return run
