"""FastAPI service for the AI Assistant and Evaluation Run Results."""

import json
import os
import re
import time
from collections import defaultdict, deque

import httpx
from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from assistant.config import get_data_dir, get_runs_dir, load_config
from assistant.llm import SpendTracker, generate_answer
from assistant.store import DocumentStore

cfg = load_config()
store = DocumentStore(get_data_dir())
spend_tracker = SpendTracker(
    cap_eur=float(cfg["llm"].get("monthly_budget_eur", 50.0)),
    cost_per_req_eur=float(cfg["llm"].get("estimated_cost_per_request_eur", 0.002)),
)

# In-memory per-IP sliding window rate limiter (60s)
_rate_buckets: dict[str, deque[float]] = defaultdict(deque)
# Anonymous question log (metadata only, no PII, 30-day retention policy)
_anonymous_logs: deque[dict] = deque(maxlen=500)

_cors_origins = [o.strip() for o in os.getenv("CORS_ORIGINS", "*").split(",") if o.strip()]
app = FastAPI(title="Demonstration project — AI Assistant & Eval API", version="0.1.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=_cors_origins,
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)


class AskRequest(BaseModel):
    question: str = Field(..., min_length=2, max_length=1000)
    document_set: str | None = Field(default="all")
    version: str = Field(default="v2")


def _enforce_rate_limit(client_ip: str) -> None:
    if client_ip == "testclient":
        return
    limit = int(cfg.get("rate_limit", {}).get("requests_per_minute", 20))
    now = time.time()
    bucket = _rate_buckets[client_ip]
    while bucket and (now - bucket[0]) > 60.0:
        bucket.popleft()
    if len(bucket) >= limit:
        raise HTTPException(status_code=429, detail="Rate limit exceeded. Try again shortly.")
    bucket.append(now)


@app.get("/health")
def health() -> dict:
    return {
        "status": "ok",
        "project": "Demonstration project",
        "passages_loaded": len(store.passages),
        "llm_provider": cfg["llm"]["provider"],
        "llm_region": cfg["llm"]["region"],
    }


@app.get("/documents")
def list_documents() -> dict:
    return {
        "document_sets": [
            {"id": doc_id, "chunks": count}
            for doc_id, count in sorted(store.doc_counts.items())
        ]
    }


def _get_client_ip(request: Request) -> str:
    if os.getenv("TRUST_PROXY") == "1":
        xff = request.headers.get("x-forwarded-for", "")
        if xff:
            return xff.split(",")[0].strip()
    return request.client.host if request.client else "local"


@app.post("/ask")
def ask(req: AskRequest, request: Request) -> dict:
    _enforce_rate_limit(_get_client_ip(request))

    versions = cfg.get("versions", {})
    if req.version not in versions:
        raise HTTPException(status_code=400, detail=f"Unknown version '{req.version}'")

    version_cfg = versions[req.version]
    t0 = time.perf_counter()
    hits = store.search(
        query=req.question,
        top_k=int(version_cfg.get("top_k", 4)),
        doc_filter=req.document_set,
    )
    try:
        answer, refused, citations = generate_answer(
            question=req.question,
            hits=hits,
            version_cfg=version_cfg,
            llm_cfg=cfg["llm"],
            spend_tracker=spend_tracker,
        )
    except RuntimeError as exc:
        raise HTTPException(status_code=429, detail=str(exc)) from exc
    except (httpx.HTTPError, KeyError, ValueError) as exc:
        raise HTTPException(status_code=502, detail="Upstream LLM request failed.") from exc

    latency_s = round(time.perf_counter() - t0, 4)
    now_ts = int(time.time())
    cutoff = now_ts - 30 * 86400
    while _anonymous_logs and _anonymous_logs[0]["ts"] < cutoff:
        _anonymous_logs.popleft()
    _anonymous_logs.append({"ts": now_ts, "version": req.version, "refused": refused, "latency_s": latency_s})

    return {
        "version": req.version,
        "question": req.question,
        "answer": answer,
        "refused": refused,
        "citations": citations,
        "latency_s": latency_s,
    }


@app.get("/runs")
def list_runs() -> dict:
    runs_dir = get_runs_dir()
    if not runs_dir.exists():
        return {"runs": []}
    summaries = []
    for path in sorted(runs_dir.glob("*.json")):
        data = json.loads(path.read_text(encoding="utf-8"))
        summaries.append({
            "version": data["version"],
            "suite": data["suite"],
            "pass_rate": data["pass_rate"],
            "total_cases": data["total_cases"],
            "passed_cases": data["passed_cases"],
            "metrics": data["metrics"],
            "timestamp": data.get("timestamp"),
        })
    return {"runs": summaries}


@app.get("/runs/{version}")
def get_run(version: str) -> dict:
    if not re.fullmatch(r"[a-zA-Z0-9_-]+", version):
        raise HTTPException(status_code=400, detail="Invalid version name")
    path = get_runs_dir() / f"{version}.json"
    if not path.exists():
        raise HTTPException(status_code=404, detail=f"No run found for version '{version}'")
    return json.loads(path.read_text(encoding="utf-8"))
