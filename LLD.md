# Low-Level Design (LLD)

**Project:** AI Eval Harness, a citation-backed AI assistant with a CI quality gate

**Related documents:** [PRD.md](PRD.md) · [HLD.md](HLD.md) · [README.md](README.md)

## 1. Code layout

| Path | Purpose |
|---|---|
| `assistant/app.py` | FastAPI routes, rate limiter, in-memory request log |
| `assistant/config.py` | Loads `config.yaml` and environment overrides |
| `assistant/store.py` | Chunking, tokenising, TF-IDF search |
| `assistant/llm.py` | Language detection, spend tracking, live and offline answers |
| `assistant/db.py` | SQLite schema, saving and reading runs |
| `harness/cli.py` | `run` and `compare` commands, gate logic |
| `harness/runner.py` | Runs a suite, saves results, compares runs |
| `harness/scorers.py` | The six metrics and the optional LLM judge |
| `harness/suites/core/cases.yaml` | The 50 test cases |
| `dashboard/web/src/` | Dashboard: `App.jsx`, `components/`, `hooks/` and `api.js` |
| `tests/` | Unit and integration tests |

## 2. API

| Method and path | Purpose | Errors |
|---|---|---|
| `GET /health` | Status, passage count and provider | None |
| `GET /documents` | Document sets and chunk counts | None |
| `POST /ask` | Answer a question | 400, 422, 429, 502 |
| `GET /runs` | Summary of the latest run of each version | None |
| `GET /runs/{version}` | Latest run of a version with every case | 400, 404 |

### `POST /ask` request

| Field | Type | Default | Rule |
|---|---|---|---|
| `question` | string | Required | 2 to 1,000 characters |
| `document_set` | string or null | `all` | `all`, `eu_ai_act` or `finlex_legislation` |
| `version` | string | `v2` | Must exist in `config.yaml` |

### `POST /ask` response

```json
{
  "version": "v2",
  "question": "What does Article 5 say about social scoring?",
  "answer": "... [1]",
  "refused": false,
  "citations": [
    {
      "index": 1,
      "doc_id": "eu_ai_act",
      "section": "Article 5 ...",
      "score": 0.42,
      "excerpt": "..."
    }
  ],
  "latency_s": 0.0031
}
```

The values above are examples.

| Status | Cause |
|---|---|
| 400 | Unknown assistant version |
| 422 | Request body fails validation |
| 429 | Rate limit exceeded, or spend cap reached |
| 502 | The LLM request failed, or its structured output was invalid |

## 3. Retrieval (`assistant/store.py`)

**Chunking.** Markdown files are split at `##` and `###` headings. A section over 380 words is split into 380-word windows that overlap by 50 words. `LICENCE.md` is skipped.

**Tokenising.** Text is lowercased and common English, Finnish and Swedish stopwords are removed. Each word adds 1.5 to its count. Words of five letters or more also add 0.35 for their first four letters and 0.35 for their first five, which helps match different word endings. Section headings are added twice more, so article numbers carry extra weight.

**Scoring.**

```text
idf(t)      = ln((N + 1) / (df(t) + 1)) + 1
weight(t)   = count(t) * idf(t)
score(q, p) = dot(q, p) / (norm(q) * norm(p))
```

`search()` scores every passage and returns the `top_k` highest. Its cost grows linearly with the number of passages, which is fine for this small data set.

## 4. Answer generation (`assistant/llm.py`)

`generate_answer()` runs these steps:

1. Detect the question's language from marker words and characters.
2. If there are no hits, or the best score is below `min_score`, return a refusal in that language.
3. If there is no `LLM_API_KEY`, or `LLM_MODE=mock`, build an offline answer.
4. Otherwise check the spend cap, then call the model at temperature 0.
5. For `v3`, validate the JSON reply (see below). For `v1` and `v2`, mark the reply as a refusal if it contains a known refusal phrase, and drop its citations.

**Live call.** The timeout is 25 seconds. A 429 or 503 response is retried up to two times, after waits of 1.5 and 3 seconds.

**Offline answer.** For each selected passage, the three sentences that share the most words with the question are kept in their original order. For questions starting with "Why does", "Why do" or "Why is", v2 also flags premise terms that are missing from the sources. `v3` behaves the same as `v2` offline.

### Structured output (`v3`)

The request includes a `response_format` built from the `StructuredAnswer` Pydantic model:

| Field | Type | Meaning |
|---|---|---|
| `answer` | string | Answer text with `[n]` markers |
| `refused` | boolean | True if the passages do not contain the answer |
| `cited_passages` | list of integers | Passages that support the answer |

`parse_structured_answer()` checks the reply against the same model. It returns only the passages that were cited. A reply that is not valid JSON, misses a field, cites no passage or cites an unknown passage raises `ValueError`, which the API returns as a 502.

### Version settings

| Setting | `v1` | `v2` | `v3` | Effect |
|---|---|---|---|---|
| `top_k` | 2 | 4 | 4 | Passages retrieved |
| `min_score` | 0.09 | 0.11 | 0.11 | Refusal cut-off |
| `cite_all_passages` | false | true | true | Use only the top passage, or all retrieved passages |
| `structured_output` | Off | Off | On | Ask for schema-checked JSON |
| System prompt | Basic | Strict | Strict, JSON | v2 adds same-language answers, full citations, premise correction and clear refusal |

## 5. Rate limiting and spend

- **Rate limiter:** a 60-second sliding window per IP address, stored as a queue of timestamps. The 21st request inside the window gets a 429.
- **Client IP:** `X-Forwarded-For` is trusted only when `TRUST_PROXY=1`. Docker Compose sets this because nginx sits in front of the API.
- **Spend tracker:** adds an estimated €0.002 for each live call and refuses calls that would pass €50.
- **Request log:** the last 500 requests, holding only time, version, refusal flag and latency.

## 6. Evaluation harness

### Test case fields

| Field | Meaning |
|---|---|
| `id`, `case_type`, `language` | Identity and grouping |
| `document_set`, `question` | What is sent to `/ask` |
| `expected_facts` | Phrases that must all appear in the answer |
| `expected_source` | Section or sections that must be cited |
| `expected_correction` | For trick questions, the correction expected |

### Metrics

| Metric | Passes when | Out-of-scope cases |
|---|---|---|
| Refusal | Out-of-scope questions are refused and all others are answered | Scored |
| Language match | The detected answer language matches the case | Scored |
| Latency | The answer takes 8 seconds or less | Scored |
| Correctness | All expected facts appear, plus the correction for trick questions | Not scored |
| Citation accuracy | Every expected source is cited. Multi-passage cases need at least two citations | Not scored |
| Groundedness | At least 45% of the answer's distinct words of four or more characters appear in the cited text | Not scored |

In live mode only, a failed correctness or groundedness rule is sent to an LLM judge that replies YES or NO at temperature 0. If the judge call fails, the rule result stands.

### Commands

```bash
harness run --suite core --version v1 --threshold 0
harness run --suite core --version v2 --threshold 85 --baseline v1
harness compare v1 v2
```

### Gate logic

```text
fail if pass_rate < threshold
fail if baseline_pass_rate - pass_rate > 3.0
```

If the baseline has no saved run, the baseline check is skipped.

### Database (`runs/eval.db`)

```mermaid
erDiagram
  runs ||--o{ run_metrics : has
  runs ||--o{ case_results : has
  runs {
    integer id PK
    text version
    text suite
    text timestamp
    integer total_cases
    integer passed_cases
    real pass_rate
  }
  run_metrics {
    integer run_id PK
    text name PK
    real value
  }
  case_results {
    integer run_id PK
    text case_id PK
    text case_type
    integer passed
    text detail
  }
```

- `save_run()` writes all three tables in one transaction, so a failed save leaves nothing behind.
- Each run adds a new row, so history is kept. The API, `compare` and the baseline check read the newest run of a version, using the index on `(version, id)`.
- `detail` holds the full case result as JSON, because it is always read as a whole.
- `run_id` is a foreign key to `runs`, and all values are passed as query parameters.

## 7. Dashboard

`App.jsx` holds the active tab and the case filters, and passes data down as props:

```text
App
├── Header
├── AskTab
│   ├── QuestionForm → ExampleList
│   ├── AnswerCard → StatusBadge
│   └── SourceList → SourceItem
├── OverviewTab → KpiCard
├── CasesTab → CaseFilters, CaseRow → StatusBadge
├── CompareTab → MetricRow
└── Footer
```

- `useAsk` holds the form values, answer, loading flag and error. It loads `/documents` on mount and calls `/ask` on submit.
- `useRuns` loads `/runs` on mount, then `/runs/{version}` for run details.
- Both hooks are used in `App`, so answers and filters are kept when the user changes tab.
- `api.js` is the only file that calls `fetch`.

In development, Vite forwards `/api` to the API. In Docker, nginx does this.

## 8. Configuration

| Variable | Purpose | Default |
|---|---|---|
| `LLM_API_KEY` | Turns on live mode | Not set (offline) |
| `LLM_MODE` | `mock` forces offline mode | Not set |
| `LLM_BASE_URL`, `LLM_MODEL` | Override the provider settings | From `config.yaml` |
| `CONFIG_PATH`, `DATA_DIR`, `RUNS_DIR` | Override file locations | Project folders |
| `CORS_ORIGINS` | Allowed origins, separated by commas | `*` (Compose uses `http://localhost:5173`) |
| `TRUST_PROXY` | Trust `X-Forwarded-For` | Not set |

## 9. CI pipeline

1. **secret-scan:** gitleaks checks the repository.
2. **test-and-eval:** installs the project, then runs ruff, pip-audit, pytest and the harness in offline mode.
3. On pull requests, the evaluation summary is posted as a comment.

## 10. Tests

- **API and harness:** health, documents, a missing run, a direct answer, a refusal, the 50-case count, and `v2` beating `v1` while passing the gate.
- **Scorers:** each of the six metrics.
- **Database:** an empty store, reading the latest run, and rolling back a failed save.
- **Structured output:** valid, refused and invalid replies from a fake LLM server, and `v2` still using plain text.

## 11. Known limits

- Groundedness is based on word overlap, so it cannot detect every unsupported claim.
- Language detection uses a small marker list and supports only three languages.
- Running the harness with `--api-url` sends requests through the rate limiter. In offline mode, 50 fast requests from one IP address will hit the limit of 20 per minute. The in-process test client is exempt.
