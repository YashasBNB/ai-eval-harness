# High-Level Design (HLD)

**Project:** AI Eval Harness, a citation-backed AI assistant with a CI quality gate

**Related documents:** [PRD.md](PRD.md) · [LLD.md](LLD.md) · [README.md](README.md)

## 1. Overview

The system has two halves that share one codebase:

- **Assistant:** retrieves passages from public legislation and produces an answer with citations.
- **Evaluation harness:** sends 50 fixed questions to the assistant, scores the answers and decides whether a version is good enough.

A React dashboard shows both. GitHub Actions runs the harness on every pull request and on pushes to `main`.

## 2. Architecture

```mermaid
flowchart LR
  User["User"] --> Web["Dashboard (React + Vite, served by nginx)"]
  Web -->|"/api"| API["Assistant API (FastAPI)"]
  API --> Store["TF-IDF store (in memory)"]
  Store --> Data["data/*.md"]
  API -->|"live mode"| LLM["Google Gemini (OpenAI-compatible API)"]
  API -->|"offline mode"| Off["Extractive answer builder"]
  CLI["Harness CLI"] -->|"POST /ask"| API
  CLI --> Score["Scorers"]
  Score --> Runs[("SQLite: runs/eval.db")]
  API -->|"reads"| Runs
  CI["GitHub Actions"] --> CLI
```

## 3. Components

| Component | Technology | Responsibility |
|---|---|---|
| Dashboard | React 18, Vite, nginx | Ask questions, view scores, browse cases, compare versions |
| Assistant API | Python 3.12, FastAPI | Validation, rate limiting, retrieval, answer generation, serving run results |
| Document store | Plain Python | Splits markdown into passages and ranks them with TF-IDF and cosine similarity |
| LLM client | httpx | Calls Gemini, tracks estimated spend, falls back to offline mode |
| Run database | SQLite | Stores every run with its metrics and case results |
| Harness | Python CLI | Runs the suite, scores the answers, saves and compares runs |
| CI pipeline | GitHub Actions | Secret scan, lint, dependency scan, unit tests, quality gate |

## 4. Main flows

### 4.1 Asking a question

```mermaid
sequenceDiagram
  participant U as Dashboard
  participant A as API
  participant S as Store
  participant L as Gemini
  U->>A: POST /ask
  A->>A: Check rate limit and version
  A->>S: Search for top passages
  S-->>A: Passages with scores
  alt Best score is below the minimum
    A-->>U: Refusal, no citations
  else Live mode
    A->>L: System prompt, passages and question
    L-->>A: Answer text
    A-->>U: Answer with citations
  else Offline mode
    A->>A: Build answer from passage sentences
    A-->>U: Answer with citations
  end
```

### 4.2 Evaluating a version

1. The CLI loads the suite from `harness/suites/core`.
2. Each question goes to `/ask`, either in process or against a running API.
3. Six scorers check each answer. A case passes only if all its metrics pass.
4. The run, its metrics and its cases are saved to SQLite in one transaction.
5. The CLI exits with an error if the pass rate is below the threshold, or more than 3 points below the baseline.

### 4.3 Gating a pull request

CI runs `v1` as the baseline and then `v2` with an 85% threshold. The scores are posted as a pull request comment, and the job fails if the gate fails. Preventing the merge itself also needs a GitHub branch protection rule that requires this check.

## 5. Data

| Data | Location | Notes |
|---|---|---|
| Source documents | `data/` | Summaries of EU AI Act articles and Finnish acts |
| Test cases | `harness/suites/core/cases.yaml` | 50 cases with expected facts and sources |
| Run results | `runs/eval.db` | SQLite database, generated and not committed |
| Settings | `config.yaml` and environment variables | Model, limits and version settings |

The document set is small enough to index in memory at startup. Run results go in a database because they are related records that build up over time.

## 6. Key design decisions

| Decision | Reason | Trade-off |
|---|---|---|
| TF-IDF rather than a vector database | No extra service, repeatable, easy to inspect | Weaker on questions worded differently from the source |
| Offline mode in CI | Free, repeatable, needs no API key | Does not measure the live model |
| Versions defined in `config.yaml` | Two versions can be compared on the same code | Changes outside the config are not versioned this way |
| Rules first, LLM judge second | Cheap and explainable scoring | Rules can be strict about wording |
| SQLite for run results | Keeps run history, needs no extra service, saves are all-or-nothing | One writer at a time, and one machine |
| Structured output added as `v3` | The refusal flag and citations come from checked fields, not text matching, and `v2` stays comparable | Needs a model that supports JSON schema output |
| OpenAI-compatible API format | The provider can be changed through settings | Limited to features common to such APIs |

## 7. Deployment

Docker Compose starts two containers:

- `assistant-api` on port 8000, bound to localhost. If no saved run exists, it first runs the suite in offline mode so the dashboard has data.
- `web` on port 5173. nginx serves the built dashboard and forwards `/api/` to the API.

## 8. Security, privacy and cost

- API keys come from environment variables and are not committed. CI scans for leaked secrets.
- Requests are limited to 20 per minute per IP address.
- Questions are limited to 1,000 characters.
- Question text is not stored by the API. In live mode it is sent to the LLM provider.
- An estimated spend cap of €50 stops live calls once it is reached.

## 9. Known limits

- The rate limiter, spend tracker and request log are held in memory. They reset on restart and are not shared between API instances.
- Because the spend tracker resets on restart, the €50 cap is not a strict monthly limit.
- The API has no user login, so it is suited to a demo rather than open public use.
