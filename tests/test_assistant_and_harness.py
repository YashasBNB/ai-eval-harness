"""Tests for the Assistant API and Evaluation Harness."""


from fastapi.testclient import TestClient

from assistant.app import app
from harness.runner import compare_versions, load_suite, run_suite


def test_health_and_documents():
    client = TestClient(app)
    health = client.get("/health")
    assert health.status_code == 200
    assert health.json()["project"] == "Demonstration project"
    assert health.json()["passages_loaded"] > 10

    docs = client.get("/documents")
    assert docs.status_code == 200
    ids = {d["id"] for d in docs.json()["document_sets"]}
    assert {"eu_ai_act", "finlex_legislation"} <= ids

    assert client.get("/runs/v2-rc1").status_code == 404


def test_ask_direct_fact_and_refusal():
def test_ask_direct_fact_and_refusal(monkeypatch):
    monkeypatch.setenv("LLM_MODE", "mock")
    client = TestClient(app)
    ok = client.post(
        "/ask",
        json={"question": "What does Article 5 say about social scoring?", "document_set": "eu_ai_act", "version": "v2"},
    )
    assert ok.status_code == 200
    body = ok.json()
    assert body["refused"] is False
    assert len(body["citations"]) >= 1
    assert "social scoring" in body["answer"].lower()

    oos = client.post(
        "/ask",
        json={"question": "What is the weather forecast for Helsinki tomorrow?", "version": "v2"},
    )
    assert oos.status_code == 200
    assert oos.json()["refused"] is True
    assert oos.json()["citations"] == []


def test_core_suite_has_50_cases_and_v2_passes_gate(tmp_path, monkeypatch):
    monkeypatch.setenv("LLM_MODE", "mock")
    monkeypatch.setenv("RUNS_DIR", str(tmp_path))
    cases = load_suite("core")
    assert len(cases) == 50

    r1 = run_suite("core", "v1")
    r2 = run_suite("core", "v2")
    min_rate = 85.0 if os.getenv("LLM_API_KEY") else 80.0
    assert r2["pass_rate"] >= min_rate
    assert r2["pass_rate"] >= 85.0
    assert r2["pass_rate"] > r1["pass_rate"]
    cmp = compare_versions("v1", "v2")
    assert cmp["v2_pass_rate"] > cmp["v1_pass_rate"]
