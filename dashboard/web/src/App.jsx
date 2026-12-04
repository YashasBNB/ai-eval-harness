import React, { useEffect, useState } from "react";

const API_BASE = import.meta.env.VITE_API_BASE || "/api";

const SAMPLE_QUESTIONS = [
  { label: "Direct fact · Art. 3", docSet: "eu_ai_act", q: "How does Article 3 define an AI system?" },
  { label: "False premise · Art. 5", docSet: "eu_ai_act", q: "Why does Article 5 of the EU AI Act allow government social scoring?" },
  { label: "Finnish · Hallintolaki 8 §", docSet: "finlex_legislation", q: "Onko viranomaisen antama neuvonta hallintolain 8 §:n mukaan maksutonta?" },
  { label: "Out of scope · Refusal", docSet: "all", q: "What is the current weather forecast for Helsinki tomorrow?" },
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

  const navItems = [
    { id: "Ask", label: "Ask Assistant", badge: "Live" },
    { id: "Overview", label: "Eval Overview", badge: selectedRun ? `${selectedRun.pass_rate}%` : null },
    { id: "Cases", label: "Test Cases", badge: selectedRun ? `${selectedRun.total_cases}` : null },
    { id: "Compare", label: "v1 vs v2 Compare", badge: v1Run && v2Run ? `+${(v2Run.pass_rate - v1Run.pass_rate).toFixed(0)}%` : null },
  ];

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="sidebar-brand">
          <span className="demo-pill">Demonstration project</span>
          <h1>AI Eval Harness</h1>
          <p>Public-sector RAG &amp; CI quality gate</p>
        </div>

        <nav className="nav" aria-label="Primary navigation">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              className={tab === item.id ? "nav-item active" : "nav-item"}
              onClick={() => setTab(item.id)}
            >
              <span>{item.label}</span>
              {item.badge && <span className="nav-badge">{item.badge}</span>}
            </button>
          ))}
        </nav>

        <div className="sidebar-status">
          <div className="status-row">
            <span className="dot ok" />
            <span>API {health ? "Connected" : "Checking..."}</span>
          </div>
          <div className="status-meta">Provider: {health?.llm_provider || "gemini"}</div>
          <div className="status-meta">Passages: {health?.passages_loaded ?? "—"}</div>
          <div className="status-meta">Data: Public only · No PII</div>
        </div>
      </aside>

      <div className="workspace">
        <header className="workspace-bar">
          <div>
            <h2 className="page-title">{navItems.find((n) => n.id === tab)?.label}</h2>
          </div>
          <div className="disclaimer-pill">
            AI-generated for demonstration only · Not legal advice
          </div>
        </header>

        <main className="main">
          {tab === "Ask" && (
            <div className="ask-layout">
              <section className="panel">
                <div className="samples">
                  <span className="samples-label">Quick prompts:</span>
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
                  <div className="controls-row">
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
                        <option value="v2">v2 (current · strict)</option>
                        <option value="v1">v1 (baseline)</option>
                      </select>
                    </label>
                  </div>

                  <textarea
                    rows={3}
                    placeholder="Ask a question about the EU AI Act or Finnish legislation (EN / FI / SV)..."
                    value={question}
                    onChange={(e) => setQuestion(e.target.value)}
                  />

                  <div className="row between">
                    <button type="submit" className="btn-primary" disabled={loadingAsk || !question.trim()}>
                      {loadingAsk ? "Searching & generating..." : "Ask assistant"}
                    </button>
                    {askResult && <span className="muted mono">Latency: {askResult.latency_s}s</span>}
                  </div>
                </form>

                {askError && <p className="error">{askError}</p>}

                {askResult && (
                  <div className="answer-panel">
                    <div className="row between">
                      <span className={askResult.refused ? "pill warn" : "pill ok"}>
                        {askResult.refused ? "Refused (out of scope)" : "Answered with citations"}
                      </span>
                      <span className="muted mono">version={askResult.version} · {askResult.latency_s}s</span>
                    </div>
                    <p className="answer-text">{askResult.answer}</p>
                  </div>
                )}
              </section>

              <section className="panel citations-panel">
                <h3>Source Passages {askResult?.citations?.length ? `(${askResult.citations.length})` : ""}</h3>
                {!askResult ? (
                  <p className="muted">Ask a question or click a quick prompt to inspect retrieved source passages and similarity scores.</p>
                ) : askResult.citations?.length === 0 ? (
                  <p className="muted">No source passages met the retrieval confidence threshold; the assistant refused instead of guessing.</p>
                ) : (
                  <div className="citations-list">
                    {askResult.citations.map((c) => (
                      <details key={c.index} className="citation" open={c.index === 1}>
                        <summary>
                          <span>
                            <strong>[{c.index}] {c.doc_id}</strong> · {c.section}
                          </span>
                          <span className="score-pill">{(c.score * 100).toFixed(0)}% match</span>
                        </summary>
                        <p>{c.excerpt}</p>
                      </details>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}

          {tab === "Overview" && (
            <section className="panel">
              <div className="row between section-head">
                <div>
                  <h3>50-Case Core Suite Scorecard</h3>
                  <p className="muted">CI blocks merges if v2 drops below 85% or regresses &gt; 3 points</p>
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
                <p className="muted">No evaluation runs found yet.</p>
              ) : (
                <div className="stats-grid">
                  <div className="stat hero-stat">
                    <span className="stat-label">Overall Pass Rate ({selectedRun.version})</span>
                    <span className="stat-val">{selectedRun.pass_rate}%</span>
                    <span className="stat-sub">{selectedRun.passed_cases} of {selectedRun.total_cases} cases passed</span>
                    <div className="bar"><div className="bar-fill ok" style={{ width: `${selectedRun.pass_rate}%` }} /></div>
                  </div>
                  {Object.entries(selectedRun.metrics || {}).map(([k, v]) => (
                    <div key={k} className="stat">
                      <span className="stat-label">{k.replace("_", " ")}</span>
                      <span className="stat-val">{v}%</span>
                      <div className="bar">
                        <div className={`bar-fill ${v >= 85 ? "ok" : "warn"}`} style={{ width: `${v}%` }} />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {tab === "Cases" && (
            <section className="panel">
              <div className="row between section-head">
                <h3>Cases ({filteredCases.length} / {selectedRun?.total_cases || 0})</h3>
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
            <section className="panel">
              {!v1Run || !v2Run ? (
                <p className="muted">Run both v1 and v2 to compare metrics.</p>
              ) : (
                <>
                  <div className="compare-banner">
                    <div className="compare-card">
                      <span className="stat-label">v1 Baseline</span>
                      <div className="stat-val">{v1Run.pass_rate}%</div>
                      <span className="muted">{v1Run.passed_cases}/{v1Run.total_cases} passed</span>
                    </div>
                    <div className="arrow">→</div>
                    <div className="compare-card">
                      <span className="stat-label">v2 Current</span>
                      <div className="stat-val">{v2Run.pass_rate}%</div>
                      <span className="muted">{v2Run.passed_cases}/{v2Run.total_cases} passed</span>
                    </div>
                    <div className={v2Run.pass_rate >= v1Run.pass_rate ? "pill ok big-pill" : "pill warn big-pill"}>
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
                          <th>Visual Comparison</th>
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
                              <td className="cap"><strong>{m.replace("_", " ")}</strong></td>
                              <td className="mono">{a}%</td>
                              <td className="mono">{b}%</td>
                              <td className="bar-cell">
                                <div className="dual-bar">
                                  <div className="bar-v1" style={{ width: `${a}%` }} title={`v1: ${a}%`} />
                                  <div className="bar-v2" style={{ width: `${b}%` }} title={`v2: ${b}%`} />
                                </div>
                              </td>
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
      </div>
    </div>
  );
}
