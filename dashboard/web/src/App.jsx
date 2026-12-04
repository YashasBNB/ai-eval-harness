import React, { useEffect, useState } from "react";

const API_BASE = import.meta.env.VITE_API_BASE || "/api";
const TABS = [
  { id: "Ask", label: "Ask" },
  { id: "Overview", label: "Overview" },
  { id: "Cases", label: "Cases" },
  { id: "Compare", label: "Compare" },
];

const EXAMPLES = [
  { label: "Article 3 definition", docSet: "eu_ai_act", q: "How does Article 3 define an AI system?" },
  { label: "False premise (Art. 5)", docSet: "eu_ai_act", q: "Why does Article 5 of the EU AI Act allow government social scoring?" },
  { label: "Finnish (Hallintolaki 8 §)", docSet: "finlex_legislation", q: "Onko viranomaisen antama neuvonta hallintolain 8 §:n mukaan maksutonta?" },
  { label: "Out of scope", docSet: "all", q: "What is the current weather forecast for Helsinki tomorrow?" },
];

export default function App() {
  const [tab, setTab] = useState("Ask");
  const [health, setHealth] = useState(null);
  const [docs, setDocs] = useState([]);
  const [runs, setRuns] = useState([]);
  const [overviewVer, setOverviewVer] = useState("v2");
  const [selectedRun, setSelectedRun] = useState(null);
  const [v1Run, setV1Run] = useState(null);
  const [v2Run, setV2Run] = useState(null);

  const [question, setQuestion] = useState("");
  const [docSet, setDocSet] = useState("all");
  const [version, setVersion] = useState("v2");
  const [askResult, setAskResult] = useState(null);
  const [askError, setAskError] = useState("");
  const [loadingAsk, setLoadingAsk] = useState(false);

  const [typeFilter, setTypeFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");

  useEffect(() => {
    fetch(`${API_BASE}/health`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then(setHealth)
      .catch(() => {});

    fetch(`${API_BASE}/documents`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d) => setDocs(d.document_sets || []))
      .catch(() => {});

    fetch(`${API_BASE}/runs`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d) => {
        const list = d.runs || [];
        setRuns(list);
        const latest = list.find((r) => r.version === "v2") || list[0];
        if (latest) {
          setOverviewVer(latest.version);
          loadRunDetails(latest.version, setSelectedRun);
        }
        if (list.some((r) => r.version === "v1")) loadRunDetails("v1", setV1Run);
        if (list.some((r) => r.version === "v2")) loadRunDetails("v2", setV2Run);
      })
      .catch(() => {});
  }, []);

  function loadRunDetails(ver, setter) {
    fetch(`${API_BASE}/runs/${ver}`)
      .then((r) => {
        if (!r.ok) throw new Error("Run not found");
        return r.json();
      })
      .then(setter)
      .catch(() => {});
  }

  function handleOverviewVersion(ver) {
    setOverviewVer(ver);
    loadRunDetails(ver, setSelectedRun);
  }

  async function submitQuestion(qText, dSet, ver) {
    if (!qText.trim()) return;
    setLoadingAsk(true);
    setAskError("");
    try {
      const resp = await fetch(`${API_BASE}/ask`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: qText, document_set: dSet, version: ver }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.detail || "Request failed");
      setAskResult(data);
    } catch (err) {
      setAskError(err.message);
    } finally {
      setLoadingAsk(false);
    }
  }

  function handleAsk(e) {
    e.preventDefault();
    submitQuestion(question, docSet, version);
  }

  const filteredCases = (selectedRun?.cases || []).filter((c) => {
    if (typeFilter !== "all" && c.case_type !== typeFilter) return false;
    if (statusFilter === "passed" && !c.passed) return false;
    if (statusFilter === "failed" && c.passed) return false;
    if (searchQuery.trim()) {
      const needle = searchQuery.toLowerCase();
      return (
        c.id.toLowerCase().includes(needle) ||
        c.question.toLowerCase().includes(needle) ||
        (c.actual_answer || "").toLowerCase().includes(needle)
      );
    }
    return true;
  });

  return (
    <div className="page">
      <header className="header">
        <div className="container header-inner">
          <div>
            <div className="eyebrow">Demonstration project</div>
            <h1 className="title">AI Assistant &amp; Evaluation Harness</h1>
          </div>
          <div className="header-meta">
            {health
              ? `${health.llm_provider} · ${health.passages_loaded} passages · public data only`
              : "Connecting…"}
          </div>
        </div>
        <div className="container">
          <nav className="nav" aria-label="Primary">
            {TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                className={tab === t.id ? "nav-link active" : "nav-link"}
                onClick={() => setTab(t.id)}
              >
                {t.label}
                {t.id === "Overview" && selectedRun ? ` (${selectedRun.pass_rate}%)` : ""}
                {t.id === "Cases" && selectedRun ? ` (${selectedRun.total_cases})` : ""}
              </button>
            ))}
          </nav>
        </div>
      </header>

      <main className="container main">
        {tab === "Ask" && (
          <div className="ask-grid">
            <section className="ask-main">
              <p className="notice">
                Answers are AI-generated from public legislative texts for demonstration only and are not legal advice.
              </p>

              <form onSubmit={handleAsk} className="form">
                <div className="form-row">
                  <label className="field">
                    <span>Document set</span>
                    <select value={docSet} onChange={(e) => setDocSet(e.target.value)}>
                      <option value="all">All public sets</option>
                      {docs.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.id} ({d.chunks} passages)
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="field">
                    <span>Version</span>
                    <select value={version} onChange={(e) => setVersion(e.target.value)}>
                      <option value="v2">v2 (current)</option>
                      <option value="v1">v1 (baseline)</option>
                    </select>
                  </label>
                </div>

                <label className="field">
                  <span>Question</span>
                  <textarea
                    rows={3}
                    placeholder="Ask in English, Finnish, or Swedish…"
                    value={question}
                    onChange={(e) => setQuestion(e.target.value)}
                  />
                </label>

                <div className="form-actions">
                  <button type="submit" className="btn" disabled={loadingAsk || !question.trim()}>
                    {loadingAsk ? "Searching sources…" : "Ask"}
                  </button>
                  <div className="examples">
                    <span className="muted">Try:</span>
                    {EXAMPLES.map((ex, i) => (
                      <React.Fragment key={ex.label}>
                        {i > 0 && <span className="sep">·</span>}
                        <button
                          type="button"
                          className="link-btn"
                          onClick={() => {
                            setQuestion(ex.q);
                            setDocSet(ex.docSet);
                            submitQuestion(ex.q, ex.docSet, version);
                          }}
                        >
                          {ex.label}
                        </button>
                      </React.Fragment>
                    ))}
                  </div>
                </div>
              </form>

              {askError && <p className="error">{askError}</p>}

              {askResult && (
                <article className="answer">
                  <div className="answer-head">
                    <span className={askResult.refused ? "status fail" : "status pass"}>
                      {askResult.refused ? "Refused — out of scope" : "Answered from sources"}
                    </span>
                    <span className="muted mono">
                      {askResult.version} · {askResult.latency_s}s
                    </span>
                  </div>
                  <p className="answer-body">{askResult.answer}</p>
                </article>
              )}
            </section>

            <aside className="sources-col">
              <h2 className="subhead">
                Sources{askResult?.citations?.length ? ` (${askResult.citations.length})` : ""}
              </h2>
              {!askResult ? (
                <p className="muted">
                  Submit a question to view the retrieved passages and similarity scores.
                </p>
              ) : askResult.citations?.length === 0 ? (
                <p className="muted">
                  No passages met the confidence threshold, so the assistant refused rather than guessing.
                </p>
              ) : (
                <ol className="sources-list">
                  {askResult.citations.map((c) => (
                    <li key={c.index} className="source-item">
                      <details open={c.index === 1}>
                        <summary>
                          <span className="source-title">
                            <strong>[{c.index}] {c.section}</strong>
                            <span className="muted"> — {c.doc_id}</span>
                          </span>
                          <span className="muted mono">{c.score}</span>
                        </summary>
                        <p className="source-excerpt">{c.excerpt}</p>
                      </details>
                    </li>
                  ))}
                </ol>
              )}
            </aside>
          </div>
        )}

        {tab === "Overview" && (
          <section>
            <div className="section-bar">
              <div>
                <h2 className="subhead">Evaluation Summary</h2>
                <p className="muted">50-case core suite · CI gate requires ≥ 85% on v2</p>
              </div>
              {runs.length > 0 && (
                <select value={overviewVer} onChange={(e) => handleOverviewVersion(e.target.value)}>
                  {runs.map((r) => (
                    <option key={r.version} value={r.version}>
                      {r.version} ({r.pass_rate}%)
                    </option>
                  ))}
                </select>
              )}
            </div>

            {!selectedRun ? (
              <p className="muted">No evaluation runs found yet.</p>
            ) : (
              <div className="kpi-grid">
                <div className="kpi">
                  <div className="kpi-label">Pass rate ({selectedRun.version})</div>
                  <div className="kpi-value">{selectedRun.pass_rate}%</div>
                  <div className="muted">
                    {selectedRun.passed_cases} of {selectedRun.total_cases} cases
                  </div>
                </div>
                {Object.entries(selectedRun.metrics || {}).map(([k, v]) => (
                  <div key={k} className="kpi">
                    <div className="kpi-label">{k.replace("_", " ")}</div>
                    <div className="kpi-value">{v}%</div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {tab === "Cases" && (
          <section>
            <div className="section-bar">
              <h2 className="subhead">
                Test Cases ({filteredCases.length} of {selectedRun?.total_cases || 0})
              </h2>
              <div className="filters">
                <input
                  type="search"
                  placeholder="Filter by ID or text…"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
                <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
                  <option value="all">All types</option>
                  <option value="direct_fact">Direct fact</option>
                  <option value="multi_passage">Multi-passage</option>
                  <option value="out_of_scope">Out of scope</option>
                  <option value="trick_premise">Trick premise</option>
                  <option value="language">Language (FI/SV)</option>
                </select>
                <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                  <option value="all">All statuses</option>
                  <option value="passed">Passed</option>
                  <option value="failed">Failed</option>
                </select>
              </div>
            </div>

            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Type</th>
                    <th>Question</th>
                    <th>Expected</th>
                    <th>Answer</th>
                    <th>Result</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredCases.map((c) => (
                    <tr key={c.id}>
                      <td className="mono">{c.id}</td>
                      <td className="muted">{c.case_type}</td>
                      <td>{c.question}</td>
                      <td className="muted">{(c.expected_facts || []).join(", ") || "Refusal"}</td>
                      <td className="answer-col">{c.actual_answer}</td>
                      <td>
                        <span className={c.passed ? "status pass" : "status fail"}>
                          {c.passed ? "PASS" : "FAIL"}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {tab === "Compare" && (
          <section>
            <div className="section-bar">
              <div>
                <h2 className="subhead">Version Comparison (v1 → v2)</h2>
                {v1Run && v2Run && (
                  <p className="muted">
                    {v1Run.pass_rate}% ({v1Run.passed_cases}/{v1Run.total_cases}) →{" "}
                    <strong>{v2Run.pass_rate}% ({v2Run.passed_cases}/{v2Run.total_cases})</strong>{" "}
                    <span className={v2Run.pass_rate >= v1Run.pass_rate ? "pass-text" : "fail-text"}>
                      ({v2Run.pass_rate >= v1Run.pass_rate ? "+" : ""}
                      {(v2Run.pass_rate - v1Run.pass_rate).toFixed(2)} pts)
                    </span>
                  </p>
                )}
              </div>
            </div>

            {!v1Run || !v2Run ? (
              <p className="muted">Run both v1 and v2 to compare metrics.</p>
            ) : (
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Metric</th>
                      <th>v1</th>
                      <th>v2</th>
                      <th>Change</th>
                    </tr>
                  </thead>
                  <tbody>
                    {Object.keys(v2Run.metrics || {}).map((m) => {
                      const a = v1Run.metrics?.[m] ?? 0;
                      const b = v2Run.metrics?.[m] ?? 0;
                      const delta = b - a;
                      return (
                        <tr key={m}>
                          <td className="cap">{m.replace("_", " ")}</td>
                          <td className="mono">{a}%</td>
                          <td className="mono">{b}%</td>
                          <td className={delta > 0 ? "pass-text mono" : delta < 0 ? "fail-text mono" : "muted mono"}>
                            {delta > 0 ? `+${delta.toFixed(2)}%` : `${delta.toFixed(2)}%`}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}
      </main>

      <footer className="footer">
        <div className="container">
          Demonstration project · Public data only (EUR-Lex &amp; Finlex) · No personal data stored
        </div>
      </footer>
    </div>
  );
}
