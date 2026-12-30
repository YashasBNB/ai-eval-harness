# Product Requirements Document (PRD)

**Project:** AI Eval Harness, a citation-backed AI assistant with a CI quality gate

**Related documents:** [HLD.md](HLD.md) · [LLD.md](LLD.md) · [README.md](README.md)

## 1. Problem

AI assistants can give confident answers that are wrong, unsupported or out of scope. This matters most for legislation, where a reader needs to see the source behind every answer.

There is a second problem for the team building the assistant. A small change to a prompt, a model or a retrieval setting can make answers worse, and ordinary unit tests do not catch it.

## 2. Goals

1. Answer questions about a fixed set of public legislation using only the supplied sources, with numbered citations.
2. Refuse questions that the sources do not cover, and correct false premises in a question.
3. Score every assistant version on the same test suite, so versions can be compared with numbers.
4. Fail any pull request that lowers quality past a set limit.

## 3. Non-goals

- Giving legal advice.
- Covering all EU or Finnish legislation. The data set is a small set of summaries.
- User accounts, saved chat history or multi-turn conversation.
- Uploading documents through the dashboard.

## 4. Users

| User | Need |
|---|---|
| Person reading legislation | A short answer with the source passage beside it |
| AI developer | Fast feedback on whether a prompt or retrieval change helped |
| Reviewer or tech lead | A clear pass or fail on each pull request, with scores |

## 5. User stories

- As a reader, I ask a question and see an answer with numbered citations, so I can check it.
- As a reader, I ask in Finnish or Swedish and get the answer in the same language.
- As a reader, I am told clearly when the sources do not contain the answer.
- As a developer, I run one command and see the pass rate and the score for each metric.
- As a developer, I compare two versions and see which metrics moved.
- As a reviewer, I see the evaluation summary as a comment on the pull request.

## 6. Functional requirements

| ID | Requirement | Where it is met |
|---|---|---|
| FR1 | Answer questions using only passages from the document set | `assistant/app.py`, `assistant/llm.py` |
| FR2 | Return the cited document, section and excerpt with each answer | `POST /ask` |
| FR3 | Refuse when no passage is relevant enough | `generate_answer` |
| FR4 | Support English, Finnish and Swedish questions | `detect_language` |
| FR5 | Support more than one assistant version, set by configuration | `config.yaml` |
| FR6 | Run a 50-case suite and save every run in a database | `harness/runner.py`, `assistant/db.py` |
| FR7 | Score correctness, groundedness, citation accuracy, refusal, language match and latency | `harness/scorers.py` |
| FR8 | Compare two saved runs | `harness compare` |
| FR9 | Fail CI when the gate is not met | `.github/workflows/ci.yml` |
| FR10 | Show questions, scores, cases and comparisons in a dashboard | `dashboard/web` |
| FR11 | Run without an API key in a deterministic offline mode | `_offline_answer` |
| FR12 | Return schema-checked JSON from the model in version `v3` | `StructuredAnswer` in `assistant/llm.py` |

## 7. Non-functional requirements

| Area | Requirement |
|---|---|
| Latency | Each answer in the suite returns within 8 seconds |
| Cost | Estimated LLM spend is capped at €50 |
| Abuse control | 20 requests per minute per IP address |
| Privacy | Question text is not stored. Only time, version, refusal flag and latency are kept, in memory |
| Repeatability | CI runs in offline mode, so results do not depend on an external model |
| Portability | The full system starts with `docker compose up --build` |
| Security | CI scans for secrets and vulnerable dependencies |

## 8. Test suite

| Case type | Count | What it checks |
|---|---|---|
| Direct fact | 20 | One fact from one section |
| Multi-passage | 10 | An answer that needs at least two sources |
| Out of scope | 8 | The assistant must refuse |
| Trick premise | 6 | The assistant must correct a false claim |
| Language | 6 | Finnish and Swedish questions |
| **Total** | **50** | |

A case passes only if every metric that applies to it passes.

## 9. Success measures

| Measure | Target | Result |
|---|---|---|
| `v2` pass rate, live Gemini | At least 85% | 96% (48/50), up from 66% (33/50) for `v1` |
| `v2` pass rate, offline CI mode | At least 85% | 98% (49/50), up from 74% (37/50) for `v1` |
| Drop against baseline | No more than 3 points | Met |

Live results were recorded on 29 Nov 2026, as stated in the README. Offline results are from a run of the current code on 30 Dec 2026.

`v3` (structured output) scores 98% in offline mode, but offline mode does not use the model's structured output. It has not been measured with live Gemini yet, so `v2` stays the default.

## 10. Risks and limits

| Risk | Current handling |
|---|---|
| The suite is small and could be over-fitted | Mixed case types. More cases are a next step |
| Offline scores do not measure the live model | Live and offline results are reported separately |
| Rule-based scoring can misjudge a valid paraphrase | Optional LLM judge as a fallback in live mode |
| Source documents are summaries and can go out of date | Sources and licence are recorded in `data/LICENCE.md` |

## 11. Possible next steps

- Add more test cases, including a held-out set not used for tuning.
- Measure `v3` with live Gemini and make it the default if it scores at least as well as `v2`.
- Run the live-model evaluation on a schedule.
- Try embedding-based retrieval and compare it with TF-IDF on the same suite.
