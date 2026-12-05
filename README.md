# AI Eval Harness — citation-backed AI assistant with a CI quality gate

A working example of how our three-person engineering team builds, tests and ships AI features: an assistant that answers questions about public-sector legislation only from official sources, with citations, plus a 50-case evaluation harness that automatically blocks any change that makes the assistant worse.

> ▶️ 3-minute walkthrough video: https://youtu.be/YOUR-VIDEO-ID · 📧 Contact: yashasnaidu3@gmail.com · Happy to show it live on a call.

![Dashboard](docs/screenshots/01-dashboard.png)

## What this shows

- **AI features that can be trusted.** Answers come only from the source documents, with numbered citations. The assistant corrects false premises and refuses out-of-scope questions.
- **Quality you can measure.** 50 test cases × 6 metrics. Every version gets a score, not just a claim.
- **Regressions blocked automatically.** A GitHub Actions gate fails any pull request that drops the score below 85% (see [screenshot](docs/screenshots/02-blocked-pr.png)).
- **Production basics.** FastAPI, React, Docker Compose, tests, linting, dependency and secret scanning, rate limiting, spend guard, GDPR-friendly logging.

## Results

| Mode | v1 (baseline) | v2 (current) | Change |
|---|---|---|---|
| Live Google Gemini (`gemini-3.5-flash-lite`) | 66% (33/50) | **96% (48/50)** | **+30 pts** |
| Offline CI mode (deterministic) | 74% (37/50) | **94% (47/50)** | **+20 pts** |

Live `v2` by metric: correctness 95%, groundedness 100%, citation accuracy 100%, refusal 100%, language match 100%, latency 100%. Live results were recorded on 29 Nov 2026.

| Blocked pull request | v1 vs v2 comparison |
|---|---|
| ![Blocked PR](docs/screenshots/02-blocked-pr.png) | ![Compare](docs/screenshots/03-v1-vs-v2-scores.png) |

| Evaluation overview (v2) | 50-case test breakdown |
|---|---|
| ![Overview](docs/screenshots/04-overview.png) | ![Cases](docs/screenshots/05-cases.png) |

## How it works

```mermaid
flowchart LR
  User["Browser (React + Vite)"] -->|HTTP| API["Assistant & Results API (FastAPI)"]
  API -->|TF-IDF retrieval| Docs["Public legislation (data/)"]
  API -->|OpenAI-compatible API| LLM["Google Gemini"]
  API -->|Reads JSON| Runs["Evaluation runs (runs/)"]
  Harness["Eval harness (Python CLI)"] -->|Calls /ask| API
  Harness -->|Writes JSON| Runs
  CI["GitHub Actions"] -->|Lint, tests, secret scan, quality gate| Harness
```

**Test suite** (`harness/suites/core/cases.yaml`, 50 cases):
- 20 direct facts
- 10 multi-passage
- 8 out-of-scope questions (must refuse)
- 6 trick / false-premise questions
- 6 in Finnish and Swedish

**Metrics:** correctness, groundedness, citation accuracy, refusal, language match and latency (≤ 8 s). Rule-based checks run first. An optional LLM-as-judge (temperature 0) acts as a fallback. CI fails if `v2` drops below 85%, or more than 3 points below the baseline.

## Run it

```bash
docker compose up --build   # UI: http://localhost:5173 · API: http://localhost:8000/health
```

Harness only (no API key needed, runs in offline mode):

```bash
uv run --extra dev pytest
uv run harness run --suite core --version v1 --threshold 0
uv run harness run --suite core --version v2 --threshold 85 --baseline v1
uv run harness compare v1 v2
```

## Data, privacy and cost controls

- **Public data only.** Summaries of EU AI Act articles (EUR-Lex) and Finnish administrative and publicity acts (Finlex). See [data/LICENCE.md](data/LICENCE.md).
- **No personal data stored.** Only anonymous request metadata (time, version, refusal flag, latency) is kept, in memory, and cleared on restart.
- **Cost and abuse controls.** A spend guard (€50/month estimate) and per-IP rate limiting (20 requests/min).
- **Offline mode.** Without `LLM_API_KEY`, everything runs deterministically. This is how CI runs.
- **AI tooling.** AI coding tools were used to speed up scaffolding. All code, prompts and test cases were reviewed and tested by the team.

## Who we are

A three-person engineering team in India, working remotely with European teams (IST overlaps the CET working day by 4–5 hours).

- **Backend:** Python (FastAPI), Node.js/Express, REST APIs and integrations
- **Frontend and mobile:** React, Flutter
- **Data:** MySQL, MongoDB, data pipelines and dashboards
- **AI/ML:** LLM features, retrieval, evaluation harnesses
- **Quality and ops:** test automation, CI/CD, Docker, cloud deployment

We work as a subcontractor on fixed-scope packages: features, maintenance tickets, test automation, data pipelines and AI evaluation. We usually start with a short paid pilot.

📧 yashasnaidu3@gmail.com · [LinkedIn](https://www.linkedin.com/in/yashas-balaji-74644137a/) · [GitHub](https://github.com/YashasBNB)

---

© 2026 Yashas Naidu and team. All rights reserved. Shared for evaluation only; no licence to reuse is granted.
