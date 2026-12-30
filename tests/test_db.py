"""Tests for the SQLite run store."""

import pytest

from assistant.db import get_latest_run, list_latest_runs, save_run


@pytest.fixture(autouse=True)
def _temp_db(tmp_path, monkeypatch):
    monkeypatch.setenv("RUNS_DIR", str(tmp_path))


def _run(version: str, pass_rate: float) -> dict:
    return {
        "version": version,
        "suite": "core",
        "timestamp": "2026-12-30T00:00:00+00:00",
        "total_cases": 1,
        "passed_cases": 1,
        "pass_rate": pass_rate,
        "metrics": {"correctness": pass_rate, "refusal": 100.0},
        "cases": [{"id": "fi-01", "case_type": "language", "passed": True, "actual_answer": "Päätös"}],
    }


def test_empty_store():
    assert list_latest_runs() == []
    assert get_latest_run("v1") is None


def test_latest_run_is_returned_with_metrics_and_cases():
    first = save_run(_run("v1", 50.0))
    second = save_run(_run("v1", 80.0))
    save_run(_run("v2", 90.0))
    assert second > first

    assert [(r["version"], r["pass_rate"]) for r in list_latest_runs()] == [("v1", 80.0), ("v2", 90.0)]
    latest = get_latest_run("v1")
    assert latest["metrics"] == {"correctness": 80.0, "refusal": 100.0}
    assert latest["cases"][0]["actual_answer"] == "Päätös"


def test_failed_save_leaves_nothing_behind():
    bad = _run("v1", 50.0)
    bad["cases"] = bad["cases"] * 2  # duplicate case ids break the primary key
    with pytest.raises(Exception, match="UNIQUE"):
        save_run(bad)
    assert get_latest_run("v1") is None
