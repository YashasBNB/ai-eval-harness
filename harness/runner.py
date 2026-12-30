"""Evaluation runner and version comparison logic."""

import os
import time
from datetime import UTC, datetime
from pathlib import Path

import httpx
import yaml
from fastapi.testclient import TestClient

from assistant.app import app
from assistant.config import load_config
from assistant.db import get_latest_run, save_run
from harness.scorers import score_case

SUITES_DIR = Path(__file__).resolve().parent / "suites"
METRIC_NAMES = [
    "correctness",
    "groundedness",
    "citation_accuracy",
    "refusal",
    "language_match",
    "latency",
]


def load_suite(suite_name: str) -> list[dict]:
    suite_dir = SUITES_DIR / suite_name
    if not suite_dir.exists():
        raise FileNotFoundError(f"Suite '{suite_name}' not found at {suite_dir}")
    cases: list[dict] = []
    for path in sorted(suite_dir.glob("*.yaml")):
        data = yaml.safe_load(path.read_text(encoding="utf-8"))
        if isinstance(data, list):
            cases.extend(data)
        elif isinstance(data, dict) and "cases" in data:
            cases.extend(data["cases"])
    return cases


def run_suite(suite_name: str, version: str, api_url: str | None = None) -> dict:
    cfg = load_config()
    cases = load_suite(suite_name)
    results: list[dict] = []

    if api_url:
        client_ctx = httpx.Client(base_url=api_url, timeout=20.0)
    else:
        client_ctx = TestClient(app)

    live_llm = bool(os.getenv("LLM_API_KEY", "").strip()) and os.getenv("LLM_MODE", "").lower() != "mock"
    with client_ctx as client:
        for idx, case in enumerate(cases):
            if live_llm and idx > 0:
                time.sleep(1.0)
            payload = {
                "question": case["question"],
                "document_set": case.get("document_set", "all"),
                "version": version,
            }
            resp = client.post("/ask", json=payload)
            for wait_s in (10.0, 20.0, 30.0):
                if resp.status_code != 502 or not live_llm:
                    break
                time.sleep(wait_s)
                resp = client.post("/ask", json=payload)
            resp.raise_for_status()
            results.append(score_case(case, resp.json(), cfg["llm"]))

    total = len(results)
    passed = sum(1 for r in results if r["passed"])
    pass_rate = round((passed / total) * 100.0, 2) if total else 0.0

    metric_summary: dict[str, float] = {}
    for m in METRIC_NAMES:
        vals = [r["metrics"][m] for r in results if m in r["metrics"]]
        metric_summary[m] = round((sum(vals) / len(vals)) * 100.0, 2) if vals else 0.0

    run_doc = {
        "version": version,
        "suite": suite_name,
        "timestamp": datetime.now(UTC).isoformat(),
        "total_cases": total,
        "passed_cases": passed,
        "pass_rate": pass_rate,
        "metrics": metric_summary,
        "cases": results,
    }

    save_run(run_doc)
    return run_doc


def compare_versions(v1: str, v2: str) -> dict:
    r1 = get_latest_run(v1)
    r2 = get_latest_run(v2)
    if r1 is None or r2 is None:
        raise LookupError(f"Both versions need a saved run: {v1}, {v2}")

    diffs = {
        "pass_rate_delta": round(r2["pass_rate"] - r1["pass_rate"], 2),
        "metrics": {},
    }
    for m in METRIC_NAMES:
        d = round(r2["metrics"].get(m, 0.0) - r1["metrics"].get(m, 0.0), 2)
        diffs["metrics"][m] = {
            v1: r1["metrics"].get(m, 0.0),
            v2: r2["metrics"].get(m, 0.0),
            "delta": d,
        }
    return {"v1": v1, "v2": v2, "v1_pass_rate": r1["pass_rate"], "v2_pass_rate": r2["pass_rate"], **diffs}
