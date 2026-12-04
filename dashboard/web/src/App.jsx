import React, { useEffect, useState } from "react";

const API_BASE = import.meta.env.VITE_API_BASE || "/api";
const TABS = ["Ask", "Overview", "Cases", "Compare"];

const SAMPLE_QUESTIONS = [
  { label: "Direct fact (Art. 3)", docSet: "eu_ai_act", q: "How does Article 3 define an AI system?" },
  { label: "False premise (Art. 5)", docSet: "eu_ai_act", q: "Why does Article 5 of the EU AI Act allow government social scoring?" },
  { label: "Finnish (Hallintolaki 8 §)", docSet: "finlex_legislation", q: "Onko viranomaisen antama neuvonta hallintolain 8 §:n mukaan maksutonta?" },
  { label: "Out of scope (Refusal)", docSet: "all", q: "What is the current weather forecast for Helsinki tomorrow?" },
];

export default function App() {
  const [tab, setTab] = useState("Ask");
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
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <span className="badge">Demonstration project</span>
          <h1>AI Assistant &amp; Evaluation Harness</h1>
          <p className="subtitle">Public-sector legislative RAG with automated 50-case CI quality gates</p>
        </div>
        <nav className="tabs" aria-label="Dashboard sections">
          {TABS.map((t) => (
            <button
              key={t}
              type="button"
              className={tab === t ? "tab active" : "tab"}
              onClick={() => setTab(t)}
            >
              {t}
            </button>
          ))}
        </nav>
      </header>

      <main className="content">
        {tab === "Ask" && (
          <section className="card">
            <div className="disclaimer">
              <strong>Notice:</strong> Answers are AI-generated from public documents for demonstration only and are not legal advice.
            </div>

            <div className="samples">
              <span className="samples-label">Try an example:</span>
              {SAMPLE_QUESTIONS.map((s) => (
                <button
                  key={s.label}
                  type="button"
                  className="chip"
                  onClick={() => {
                    setQuestion(s.q);
                    setDocSet(s.docSet);
                    submitQuestion(s.q, s.docSet, version);
                  }}
                >
                  {s.label}
                </button>
              ))}
            </div>

            <form onSubmit={handleAsk} className="ask-form">
              <div className="row">
                <label className="field">
                  <span>Document set</span>
                  <select value={docSet} onChange={(e) => setDocSet(e.target.value)}>
                    <option value="all">All public sets</option>
                    {docs.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.id} ({d.chunks} chunks)
                      </option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  <span>Assistant version</span>
                  <select value={version} onChange={(e) => setVersion(e.target.value)}>
                    <option value="v2">v2 (current)</option>
                    <option value="v1">v1 (baseline)</option>
                  </select>
                </label>
              </div>
              <textarea
                rows={3}
                placeholder="Ask a question about the EU AI Act or Finnish administrative/publicity legislation..."
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
              />
              <div className="row between">
                <button type="submit" className="btn-primary" disabled={loadingAsk || !question.trim()}>
                  {loadingAsk ? "Searching sources..." : "Ask assistant"}
                </button>
                {askResult && (
                  <span className="muted">Last response: {askResult.latency_s}s</span>
                )}
              </div>
            </form>

            {askError && <p className="error">{askError}</p>}

            {askResult && (
              <div className="answer-box">
                <div className="answer-meta">
                  <span className={askResult.refused ? "pill warn" : "pill ok"}>
                    {askResult.refused ? "Refused (out of scope)" : "Answered with citations"}
                  </span>
                  <span className="meta-tag">Version: {askResult.version}</span>
                  <span className="meta-tag">Latency: {askResult.latency_s}s</span>
                </div>
                <p className="answer-text">{askResult.answer}</p>
                {askResult.citations?.length > 0 && (
                  <div className="citations">
                    <h3>Source Passages ({askResult.citations.length})</h3>
                    {askResult.citations.map((c) => (
                      <details key={c.index} className="citation" open={c.index === 1}>
                        <summary>
                          <span>
                            <strong>[{c.index}] {c.doc_id}</strong> — {c.section}
                          </span>
                          <span className="score-pill">score {c.score}</span>
                        </summary>
                        <p>{c.excerpt}</p>
                      </details>
                    ))}
                  </div>
                )}
              </div>
            )}
          </section>
        )}

        {tab === "Overview" && (
          <section className="card">
            <div className="row between section-head">
              <div>
                <h2>Evaluation Overview</h2>
                <p className="muted">50-case core suite across 6 automated quality &amp; safety metrics</p>
              </div>
              {runs.length > 0 && (
                <select value={overviewVer} onChange={(e) => handleOverviewVersion(e.target.value)}>
                  {runs.map((r) => (
                    <option key={r.version} value={r.version}>
                      Version {r.version} ({r.pass_rate}%)
                    </option>
                  ))}
                </select>
              )}
            </div>
            {!selectedRun ? (
              <p className="muted">No evaluation runs found yet. Run <code>harness run --suite core --version v2</code>.</p>
            ) : (
              <div className="stats-grid">
                <div className="stat highlight">
                  <span className="stat-label">Pass Rate ({selectedRun.version})</span>
                  <span className="stat-val">{selectedRun.pass_rate}%</span>
                  <div className="bar"><div className="bar-fill" style={{ width: `${selectedRun.pass_rate}%` }} /></div>
                </div>
                <div className="stat">
                  <span className="stat-label">Cases Passed</span>
                  <span className="stat-val">{selectedRun.passed_cases} / {selectedRun.total_cases}</span>
                  <span className="stat-sub">Suite: {selectedRun.suite}</span>
                </div>
                {Object.entries(selectedRun.metrics || {}).map(([k, v]) => (
                  <div key={k} className="stat">
                    <span className="stat-label">{k.replace("_", " ")}</span>
                    <span className="stat-val">{v}%</span>
                    <div className="bar"><div className="bar-fill" style={{ width: `${v}%` }} /></div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {tab === "Cases" && (
          <section className="card">
            <div className="row between section-head">
              <h2>Test Cases ({filteredCases.length} / {selectedRun?.total_cases || 0})</h2>
              <div className="row">
                <input
                  type="search"
                  className="search-input"
                  placeholder="Search ID, question, answer..."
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
              <table className="cases-table">
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Type</th>
                    <th>Question</th>
                    <th>Expected</th>
                    <th>Actual Answer</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredCases.map((c) => (
                    <tr key={c.id}>
                      <td className="mono">{c.id}</td>
                      <td><span className="type-tag">{c.case_type}</span></td>
                      <td>{c.question}</td>
                      <td className="muted">{(c.expected_facts || []).join(", ") || "Refusal"}</td>
                      <td className="answer-cell">{c.actual_answer}</td>
                      <td>
                        <span className={c.passed ? "pill ok" : "pill warn"}>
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
          <section className="card">
            <h2>Version Comparison (v1 vs v2)</h2>
            {!v1Run || !v2Run ? (
              <p className="muted">Run both v1 and v2 to compare metrics.</p>
            ) : (
              <>
                <div className="compare-banner">
                  <div>
                    <span className="stat-label">v1 Baseline</span>
                    <div className="stat-val">{v1Run.pass_rate}%</div>
                  </div>
                  <div className="arrow">→</div>
                  <div>
                    <span className="stat-label">v2 Current</span>
                    <div className="stat-val">{v2Run.pass_rate}%</div>
                  </div>
                  <div className={v2Run.pass_rate >= v1Run.pass_rate ? "pill ok" : "pill warn"}>
                    {v2Run.pass_rate >= v1Run.pass_rate ? "+" : ""}
                    {(v2Run.pass_rate - v1Run.pass_rate).toFixed(2)}% overall
                  </div>
                </div>
                <div className="table-wrap">
                  <table className="cases-table">
                    <thead>
                      <tr>
                        <th>Metric</th>
                        <th>v1</th>
                        <th>v2</th>
                        <th>Delta</th>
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
                            <td className={delta > 0 ? "pos mono" : delta < 0 ? "neg mono" : "muted mono"}>
                              {delta > 0 ? `+${delta.toFixed(2)}%` : `${delta.toFixed(2)}%`}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </section>
        )}
      </main>

      <footer className="footer">
        Demonstration project · Public-sector data only (EUR-Lex &amp; Finlex) · No personal data stored
      </footer>
    </div>
  );
}
