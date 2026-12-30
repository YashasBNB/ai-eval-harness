"""LLM client with OpenAI-compatible API + deterministic offline fallback."""

import os
import re
import time

import httpx
from pydantic import BaseModel, ConfigDict, Field, ValidationError

from assistant.store import Passage

FI_MARKERS = {"mikä", "mitä", "miten", "milloin", "onko", "kuinka", "viranomaisen", "asiakirja", "hallintolaki", "laki", "koskee", "päätös", "neuvonta"}
SV_MARKERS = {"vad", "vilken", "hur", "när", "myndigheten", "ärende", "förvaltningslag", "rådgivning", "avgiftsfri", "språkbruk", "beslut"}

REFUSAL_MESSAGES = {
    "en": "I cannot answer this from the provided public sources because the documents do not cover this topic.",
    "fi": "En voi vastata tähän annettujen julkisten lähteiden perusteella, koska asiakirjat eivät kata tätä aihetta.",
    "sv": "Jag kan inte svara på detta utifrån de angivna offentliga källorna eftersom dokumenten inte täcker detta ämne.",
}


def detect_language(text: str) -> str:
    """Lightweight EN/FI/SV detector shared by assistant and harness."""
    words = set(re.findall(r"[a-zA-ZäöåÄÖÅ]+", text.lower()))
    if words & FI_MARKERS or "ä" in text.lower() and "å" not in text.lower() and any(w.endswith(("ssa", "ssä", "lla", "llä", "sta", "stä", "ksi", "ään")) for w in words):
        return "fi"
    if words & SV_MARKERS or "å" in text.lower():
        return "sv"
    return "en"


class StructuredAnswer(BaseModel):
    """The JSON object the model must return when structured output is on."""

    model_config = ConfigDict(extra="forbid")

    answer: str = Field(min_length=1, description="Answer text with [n] citation markers")
    refused: bool = Field(description="True if the passages do not contain the answer")
    cited_passages: list[int] = Field(description="Numbers of the passages that support the answer")


STRUCTURED_RESPONSE_FORMAT = {
    "type": "json_schema",
    "json_schema": {
        "name": "structured_answer",
        "strict": True,
        "schema": StructuredAnswer.model_json_schema(),
    },
}


def parse_structured_answer(content: str, citations: list[dict]) -> tuple[str, bool, list[dict]]:
    """Validate the model's JSON and keep only the passages it cited.

    Raises ValueError if the JSON does not match the schema or cites unknown passages.
    """
    try:
        parsed = StructuredAnswer.model_validate_json(content)
    except ValidationError as exc:
        raise ValueError("Model reply does not match the answer schema") from exc
    if parsed.refused:
        return parsed.answer, True, []
    cited = set(parsed.cited_passages)
    if not cited or not cited <= {c["index"] for c in citations}:
        raise ValueError("Model cited no passage or an unknown passage")
    return parsed.answer, False, [c for c in citations if c["index"] in cited]


class SpendTracker:
    """Tracks estimated LLM API spend against the configured monthly cap."""

    def __init__(self, cap_eur: float, cost_per_req_eur: float) -> None:
        self.cap_eur = cap_eur
        self.cost_per_req_eur = cost_per_req_eur
        self.spent_eur = 0.0

    def allow(self) -> bool:
        return (self.spent_eur + self.cost_per_req_eur) <= self.cap_eur

    def record(self) -> None:
        self.spent_eur += self.cost_per_req_eur


def _offline_answer(
    question: str, hits: list[tuple[Passage, float]], cite_all: bool, lang: str, min_score: float
) -> tuple[str, list[dict]]:
    """Deterministic extractive answer from top passages for CI/offline mode."""
    relevant = [(p, s) for p, s in hits if s >= max(0.05, min_score * 0.5)]
    if lang in ("fi", "sv"):
        same_lang = [(p, s) for p, s in relevant if detect_language(p.text) == lang]
        if same_lang:
            relevant = same_lang
    selected = relevant if cite_all else relevant[:1]
    q_words = set(re.findall(r"[a-zA-Z0-9äöåÄÖÅ]{3,}", question.lower()))
    citations: list[dict] = []
    parts: list[str] = []

    for idx, (passage, score) in enumerate(selected, start=1):
        lines = [ln.strip() for ln in passage.text.splitlines() if ln.strip() and not ln.strip().startswith("#")]
        body = " ".join(lines)
        sentences = [s.strip() for s in re.split(r"(?<!\b\d)(?<=[.!?])\s+", body) if s.strip()]
        if len(sentences) <= 3:
            snippet = body
        else:
            # Pick the 3 sentences with highest query term overlap, preserving order
            scored_s = sorted(
                enumerate(sentences),
                key=lambda item: sum(1 for w in q_words if w in item[1].lower()),
                reverse=True,
            )[:3]
            top_indices = sorted(i for i, _ in scored_s)
            snippet = " ".join(sentences[i] for i in top_indices)

        if snippet:
            parts.append(f"{snippet} [{idx}]")
            citations.append({
                "index": idx,
                "doc_id": passage.doc_id,
                "section": passage.section,
                "score": round(score, 4),
                "excerpt": body[:1500],
            })

    if not parts:
        return REFUSAL_MESSAGES[lang], []
    answer = " ".join(parts)
    if cite_all and question.lower().startswith(("why does ", "why do ", "why is ")):
        # Flag unsupported premise terms in "Why does..." questions instead of silently echoing
        premise_terms = [t for t in re.findall(r"10\^\d+|\b\d+\b|exempt|allow|exclude|cap", question.lower()) if t not in answer.lower()]
        if premise_terms:
            answer = f"The sources do not support that premise (not {', '.join(premise_terms)}): {answer}"
    return answer, citations
    return " ".join(parts), citations


def generate_answer(
    question: str,
    hits: list[tuple[Passage, float]],
    version_cfg: dict,
    llm_cfg: dict,
    spend_tracker: SpendTracker,
) -> tuple[str, bool, list[dict]]:
    """Return (answer, refused, citations)."""
    lang = detect_language(question)
    min_score = float(version_cfg.get("min_score", 0.12))
    cite_all = bool(version_cfg.get("cite_all_passages", True))

    if not hits or hits[0][1] < min_score:
        return REFUSAL_MESSAGES[lang], True, []

    api_key = os.getenv("LLM_API_KEY", "").strip()
    llm_mode = os.getenv("LLM_MODE", "").strip().lower()

    if not api_key or llm_mode == "mock":
        answer, citations = _offline_answer(question, hits, cite_all, lang, min_score)
        return answer, not bool(citations), citations

    if not spend_tracker.allow():
        raise RuntimeError("Monthly LLM spending cap reached.")

    context_blocks = []
    citations = []
    selected = hits if cite_all else hits[:1]
    for idx, (passage, score) in enumerate(selected, start=1):
        context_blocks.append(f"[{idx}] ({passage.doc_id} — {passage.section}):\n{passage.text}")
        citations.append({
            "index": idx,
            "doc_id": passage.doc_id,
            "section": passage.section,
            "score": round(score, 4),
            "excerpt": passage.text[:1500],
        })

    messages = [
        {"role": "system", "content": version_cfg["system_prompt"]},
        {
            "role": "user",
            "content": "Sources:\n" + "\n\n".join(context_blocks) + f"\n\nQuestion ({lang}): {question}",
        },
    ]

    url = llm_cfg["base_url"].rstrip("/") + "/chat/completions"
    payload = {
        "model": llm_cfg["model"],
        "temperature": float(llm_cfg.get("temperature", 0.0)),
        "messages": messages,
    }
    structured = bool(version_cfg.get("structured_output", False))
    if structured:
        payload["response_format"] = STRUCTURED_RESPONSE_FORMAT
    headers = {"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"}

    with httpx.Client(timeout=25.0) as client:
        for attempt in range(3):
            resp = client.post(url, json=payload, headers=headers)
            if resp.status_code in (429, 503) and attempt < 2:
                time.sleep(1.5 * (attempt + 1))
                continue
            resp.raise_for_status()
            break
        spend_tracker.record()
        content = resp.json()["choices"][0]["message"]["content"].strip()

    if structured:
        return parse_structured_answer(content, citations)

    refused = any(
        phrase in content.lower()
        for phrase in ("cannot answer", "do not cover", "not in the sources", "en voi vastata", "kan inte svara")
    )
    return content, refused, ([] if refused else citations)
