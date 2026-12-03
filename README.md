# Demonstration Project — AI Assistant & Evaluation Harness

A demonstration project showing how our team builds, tests, and ships a citation-backed AI assistant on public-sector legislative documents with an automated 50-case evaluation harness and CI quality gate.

## Architecture

```mermaid
flowchart LR
  User["Browser (React + Vite)"] -->|HTTP| API["Assistant & Results API (FastAPI)"]
  API -->|TF-IDF Retrieval| Docs["Public Data Sets (data/)"]
  API -->|Optional OpenAI-compatible API| LLM["Hosted LLM (Google Gemini)"]
  API -->|Reads JSON| Runs["Evaluation Runs (runs/)"]
  Harness["Eval Harness (Python CLI)"] -->|Calls /ask| API
  Harness -->|Writes JSON| Runs
  CI["GitHub Actions"] -->|Lint, pytest, secret scan, harness gate| Harness
```

## Run Locally in One Command

With Docker Compose:
```bash
docker compose up --build
```
Then open `http://localhost:5173` (or `http://localhost:8000/health` for the API).

Or run the evaluation harness locally with `uv`:
```bash
uv run --extra dev pytest
uv run harness run --suite core --version v1 --threshold 0
uv run harness run --suite core --version v2 --threshold 85 --baseline v1
uv run harness compare v1 v2
```

## How the Evaluation Harness Works

The core suite (`harness/suites/core/cases.yaml`) contains **50 YAML test cases**:
- **20** direct fact cases
- **10** multi-passage cases
- **8** out-of-scope cases (must be refused)
- **6** trick / false-premise cases
- **6** Finnish & Swedish language cases

Each case is scored on 6 metrics: `correctness`, `groundedness`, `citation_accuracy`, `refusal`, `language_match`, and `latency` (<= 8s). Rule checks run first; an optional LLM-as-judge (`temperature=0`) acts as fallback when `LLM_API_KEY` is set. CI blocks any pull request that drops `v2` below **85%** or lowers the pass rate by more than **3 points** vs baseline.

## Data Sources, Licences & Privacy

- **Public Data Only:** Condensed summaries of key EU AI Act articles (EUR-Lex, Decision 2011/833/EU) and Finnish Administrative & Publicity Acts excerpts (Finlex, Copyright Act § 9). See [`data/LICENCE.md`](data/LICENCE.md).
- **LLM Provider & Region:** Google Gemini (`gemini-3.5-flash-lite` via `generativelanguage.googleapis.com/v1beta/openai`; region depends on Google Gemini API routing unless overridden via `LLM_BASE_URL`).
- **Spend & Rate Controls:** In-app spend guard (€50/month estimate, resets on restart) plus provider-side budget alert, and per-IP rate limiting (20 req/min, supports `TRUST_PROXY=1` for `X-Forwarded-For`).
- **Offline CI Mode:** When `LLM_API_KEY` is unset, the assistant and harness run in deterministic offline (CI) mode using extractive passage matching. Set `LLM_API_KEY` in `.env` for live Gemini runs.
- **No User Data Stored:** No personal data is collected; only anonymous question metadata logs (timestamp, version, refusal flag, latency) are kept in memory and deleted after 30 days.
- **AI Tooling Notice:** AI coding tools were used to accelerate scaffolding; all code, prompts, and test cases were reviewed and tested by the engineering team.
