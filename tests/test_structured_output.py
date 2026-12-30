"""Tests for structured (JSON schema) LLM output, using a fake LLM server."""

import json

import httpx
import pytest
from fastapi.testclient import TestClient

from assistant import llm
from assistant.app import app

QUESTION = {"question": "What does Article 5 say about social scoring?", "document_set": "eu_ai_act"}


@pytest.fixture
def fake_llm(monkeypatch):
    """Route live LLM calls to a local handler and record what was sent."""
    state = {"content": "", "requests": []}

    def handler(request: httpx.Request) -> httpx.Response:
        state["requests"].append(json.loads(request.content))
        return httpx.Response(200, json={"choices": [{"message": {"content": state["content"]}}]})

    real_client = httpx.Client
    monkeypatch.setattr(
        llm.httpx, "Client", lambda **kw: real_client(transport=httpx.MockTransport(handler), **kw)
    )
    monkeypatch.setenv("LLM_API_KEY", "test-key")
    monkeypatch.delenv("LLM_MODE", raising=False)
    return state


def _ask(version: str) -> httpx.Response:
    return TestClient(app).post("/ask", json={**QUESTION, "version": version})


def test_v3_requests_schema_and_keeps_only_cited_passages(fake_llm):
    fake_llm["content"] = json.dumps(
        {"answer": "Social scoring is prohibited [2].", "refused": False, "cited_passages": [2]}
    )
    body = _ask("v3").json()
    assert fake_llm["requests"][0]["response_format"]["type"] == "json_schema"
    assert body["answer"] == "Social scoring is prohibited [2]."
    assert [c["index"] for c in body["citations"]] == [2]


def test_v3_uses_refused_field(fake_llm):
    fake_llm["content"] = json.dumps({"answer": "Not covered.", "refused": True, "cited_passages": []})
    body = _ask("v3").json()
    assert body["refused"] is True
    assert body["citations"] == []


@pytest.mark.parametrize(
    "content",
    [
        "plain text",
        '{"answer": "Missing fields"}',
        '{"answer": "Unknown source [9].", "refused": false, "cited_passages": [9]}',
        '{"answer": "No source.", "refused": false, "cited_passages": []}',
    ],
)
def test_v3_invalid_output_returns_502(fake_llm, content):
    fake_llm["content"] = content
    assert _ask("v3").status_code == 502


def test_v2_still_uses_plain_text(fake_llm):
    fake_llm["content"] = "Social scoring is prohibited [1]."
    body = _ask("v2").json()
    assert "response_format" not in fake_llm["requests"][0]
    assert body["answer"] == "Social scoring is prohibited [1]."
