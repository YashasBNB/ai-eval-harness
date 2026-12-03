"""Unit tests for all 6 evaluation harness metric scorers."""

import pytest

from harness.scorers import score_case


@pytest.fixture(autouse=True)
def _force_mock_mode(monkeypatch):
    monkeypatch.setenv("LLM_MODE", "mock")


def _resp(answer: str, refused: bool = False, citations: list | None = None, latency_s: float = 0.5) -> dict:
    return {
        "answer": answer,
        "refused": refused,
        "citations": citations if citations is not None else [
            {"index": 1, "doc_id": "eu_ai_act", "section": "Article 5", "excerpt": answer}
        ],
        "latency_s": latency_s,
    }


def test_refusal_scorer():
    oos = {"id": "t1", "case_type": "out_of_scope", "language": "en", "question": "Weather?"}
    assert score_case(oos, _resp("I cannot answer this.", refused=True, citations=[]), {})["metrics"]["refusal"] == 1
    assert score_case(oos, _resp("It is sunny.", refused=False), {})["metrics"]["refusal"] == 0


def test_citation_accuracy_single_and_multi():
    single = {
        "id": "t2", "case_type": "direct_fact", "language": "en",
        "question": "Art 5?", "expected_facts": ["prohibited"], "expected_source": "Article 5",
    }
    assert score_case(single, _resp("Social scoring is prohibited."), {})["metrics"]["citation_accuracy"] == 1

    multi = {
        "id": "t3", "case_type": "multi_passage", "language": "en",
        "question": "Art 5 & 99?", "expected_facts": ["prohibited"], "expected_source": ["Article 5", "Article 99"],
    }
    one_cit = _resp("Social scoring is prohibited.", citations=[{"doc_id": "eu_ai_act", "section": "Article 5", "excerpt": "prohibited"}])
    two_cit = _resp("Social scoring is prohibited.", citations=[
        {"doc_id": "eu_ai_act", "section": "Article 5", "excerpt": "Social scoring is prohibited."},
        {"doc_id": "eu_ai_act", "section": "Article 99", "excerpt": "Social scoring is prohibited."},
    ])
    assert score_case(multi, one_cit, {})["metrics"]["citation_accuracy"] == 0
    assert score_case(multi, two_cit, {})["metrics"]["citation_accuracy"] == 1


def test_language_match_scorer():
    fi_case = {"id": "t4", "case_type": "language", "language": "fi", "question": "Mikä?", "expected_facts": ["hyvää"]}
    assert score_case(fi_case, _resp("Viranomaisen neuvonta edistää hyvää hallintoa."), {})["metrics"]["language_match"] == 1
    assert score_case(fi_case, _resp("This is in English."), {})["metrics"]["language_match"] == 0


def test_trick_premise_requires_explicit_correction():
    trick = {
        "id": "t5", "case_type": "trick_premise", "language": "en",
        "question": "Why 10^18?", "expected_facts": ["10^25"], "expected_correction": "not 10^18",
        "expected_source": "Article 51",
    }
    no_corr = _resp("The threshold is 10^25 FLOPs.", citations=[{"doc_id": "eu_ai_act", "section": "Article 51", "excerpt": "The threshold is 10^25 FLOPs."}])
    unrelated_not = _resp("The threshold is 10^25 FLOPs, not negligible.", citations=[{"doc_id": "eu_ai_act", "section": "Article 51", "excerpt": "The threshold is 10^25 FLOPs, not negligible."}])
    with_corr = _resp("It is not 10^18 FLOPs; the threshold is 10^25 FLOPs.", citations=[{"doc_id": "eu_ai_act", "section": "Article 51", "excerpt": "It is not 10^18 FLOPs; the threshold is 10^25 FLOPs."}])
    assert score_case(trick, no_corr, {})["metrics"]["correctness"] == 0
    assert score_case(trick, unrelated_not, {})["metrics"]["correctness"] == 0
    assert score_case(trick, with_corr, {})["metrics"]["correctness"] == 1


def test_groundedness_and_latency_scorers():
    case = {"id": "t6", "case_type": "direct_fact", "language": "en", "question": "Q?", "expected_facts": ["alpha"], "expected_source": "Article 5"}
    ungrounded = _resp("Alpha beta gamma delta epsilon.", citations=[{"doc_id": "eu_ai_act", "section": "Article 5", "excerpt": "completely unrelated text"}])
    slow = _resp("Alpha.", latency_s=8.5)
    assert score_case(case, ungrounded, {})["metrics"]["groundedness"] == 0
    assert score_case(case, slow, {})["metrics"]["latency"] == 0
