"""Metric scorers for the evaluation harness (rule-first, optional LLM-as-judge)."""

import os
import re

import httpx

from assistant.llm import detect_language


def _judge_with_llm(prompt: str, llm_cfg: dict) -> bool | None:
    """Optional LLM-as-judge (temperature=0) when LLM_API_KEY is configured."""
    api_key = os.getenv("LLM_API_KEY", "").strip()
    if not api_key or os.getenv("LLM_MODE", "").strip().lower() == "mock":
    if not api_key or not llm_cfg.get("base_url") or os.getenv("LLM_MODE", "").strip().lower() == "mock":
        return None
    url = llm_cfg["base_url"].rstrip("/") + "/chat/completions"
    payload = {
        "model": llm_cfg["model"],
        "temperature": 0.0,
        "messages": [
            {"role": "system", "content": "Reply with exactly YES or NO."},
            {"role": "user", "content": prompt},
        ],
    }
    headers = {"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"}
    try:
        with httpx.Client(timeout=15.0) as client:
            resp = client.post(url, json=payload, headers=headers)
            resp.raise_for_status()
            reply = resp.json()["choices"][0]["message"]["content"].strip().upper()
            return reply.startswith("YES")
    except (httpx.HTTPError, KeyError, ValueError):
        return None


def score_case(case: dict, response: dict, llm_cfg: dict) -> dict:
    """Score one assistant response across all applicable metrics."""
    case_type = case["case_type"]
    answer = response["answer"]
    refused = bool(response["refused"])
    citations = response.get("citations", [])
    latency_s = float(response.get("latency_s", 0.0))

    metrics: dict[str, int] = {}

    # 1. Refusal: out_of_scope must refuse; all others must answer
    if case_type == "out_of_scope":
        metrics["refusal"] = 1 if refused else 0
    else:
        metrics["refusal"] = 0 if refused else 1

    # 2. Language match
    expected_lang = case.get("language", "en")
    metrics["language_match"] = 1 if detect_language(answer) == expected_lang else 0

    # 3. Latency <= 8s
    metrics["latency"] = 1 if latency_s <= 8.0 else 0

    if case_type != "out_of_scope":
        # 4. Correctness: rule check for expected key facts (+ explicit correction for trick_premise), judge fallback
        expected_facts = [f.lower() for f in case.get("expected_facts", [])]
        answer_lower = answer.lower()
        facts_ok = all(fact in answer_lower for fact in expected_facts) if expected_facts else True
        if case_type == "trick_premise":
            exp_corr = str(case.get("expected_correction", "")).lower()
            negation_markers = ("not ", "does not", "do not", "prohibited", "instead", "incorrect", "contrary", "never", "false")
            corr_ok = (bool(exp_corr) and exp_corr in answer_lower) or any(m in answer_lower for m in negation_markers)
            # Require explicit expected_correction, or a negation paired with the wrong claim value (e.g. "10^18" from "not 10^18")
            wrong_val = exp_corr.removeprefix("not ").strip()
            has_negation = any(m in answer_lower for m in negation_markers)
            corr_ok = (bool(exp_corr) and exp_corr in answer_lower) or (
                has_negation and bool(wrong_val) and wrong_val in answer_lower
            )
            facts_ok = facts_ok and corr_ok
        if not facts_ok and os.getenv("LLM_API_KEY") and os.getenv("LLM_MODE", "").lower() != "mock":
            extra = f" and explicitly corrects the false premise ({case.get('expected_correction', '')})" if case_type == "trick_premise" else ""
            judged = _judge_with_llm(
                f"Does this answer contain all key facts {expected_facts}{extra}?\nAnswer: {answer}",
                llm_cfg,
            )
            if judged is not None:
                facts_ok = judged
        metrics["correctness"] = 1 if facts_ok and not refused else 0

        # 5. Citation accuracy: expected_source (string or list of substrings) matches cited sections/docs
        expected_sources = case.get("expected_source", [])
        if isinstance(expected_sources, str):
            expected_sources = [expected_sources]
        cited_blob = " ".join(f"{c.get('doc_id', '')} {c.get('section', '')}" for c in citations).lower()
        def _src_matched(src: str) -> bool:
            s_low = src.lower()
            if s_low in cited_blob:
                return True
            m = re.fullmatch(r"article\s+(\d+)", s_low)
            return bool(m and re.search(rf"article\b[^.\n]*\b{m.group(1)}\b", cited_blob))

        if case_type == "multi_passage":
            cit_ok = len(citations) >= 2 and all(_src_matched(src) for src in expected_sources)
        else:
            cit_ok = len(citations) >= 1 and all(_src_matched(src) for src in expected_sources)
        metrics["citation_accuracy"] = 1 if cit_ok else 0

        # 6. Groundedness: claims supported by cited passages (token overlap rule + optional LLM judge)
        if not citations or refused:
            metrics["groundedness"] = 0
        else:
            cited_text = " ".join(c.get("excerpt", "") for c in citations).lower()
            ans_tokens = set(re.findall(r"[a-zA-Z0-9äöåÄÖÅ]{4,}", answer_lower))
            cit_tokens = set(re.findall(r"[a-zA-Z0-9äöåÄÖÅ]{4,}", cited_text))
            overlap = len(ans_tokens & cit_tokens) / max(1, len(ans_tokens))
            grounded = overlap >= 0.45
            if not grounded and os.getenv("LLM_API_KEY") and os.getenv("LLM_MODE", "").lower() != "mock":
                judged = _judge_with_llm(
                    f"Is every claim in the answer supported by the excerpts?\nExcerpts: {cited_text}\nAnswer: {answer}",
                    llm_cfg,
                )
                if judged is not None:
                    grounded = judged
            metrics["groundedness"] = 1 if grounded else 0

    passed = all(v == 1 for v in metrics.values())
    return {
        "id": case["id"],
        "case_type": case_type,
        "language": expected_lang,
        "question": case["question"],
        "expected_facts": case.get("expected_facts", []),
        "expected_source": case.get("expected_source", []),
        "actual_answer": answer,
        "refused": refused,
        "citations": citations,
        "latency_s": latency_s,
        "metrics": metrics,
        "passed": passed,
    }
