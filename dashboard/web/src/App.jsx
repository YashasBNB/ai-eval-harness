import React, { useEffect, useState } from "react";

const API_BASE = import.meta.env.VITE_API_BASE || "/api";
const TABS = ["Ask", "Overview", "Cases", "Compare"];

export default function App() {
  const [tab, setTab] = useState("Ask");
  const [docs, setDocs] = useState([]);
  const [runs, setRuns] = useState([]);
  const [selectedRun, setSelectedRun] = useState(null);
  const [v1Run, setV1Run] = useState(null);
  const [v2Run, setV2Run] = useState(null);

  // Ask state
  const [question, setQuestion] = useState("");
  const [docSet, setDocSet] = useState("all");
  const [version, setVersion] = useState("v2");
  const [askResult, setAskResult] = useState(null);
  const [askError, setAskError] = useState("");
  const [loadingAsk, setLoadingAsk] = useState(false);

  // Cases filter state
  const [typeFilter, setTypeFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");

  useEffect(() => {
    fetch(`${API_BASE}/documents`)
      .then((r) => r.json())
      .then((d) => setDocs(d.document_sets || []))
      .catch(() => { });

    fetch(`${API_BASE}/runs`)
      .then((r) => r.json())
      .then((d) => {
        const list = d.runs || [];
        setRuns(list);
        const latest = list.find((r) => r.version === "v2") || list[0];
        if (latest) loadRunDetails(latest.version, setSelectedRun);
        if (list.some((r) => r.version === "v1")) loadRunDetails("v1", setV1Run);
        if (list.some((r) => r.version === "v2")) loadRunDetails("v2", setV2Run);
      })
      .catch(() => { });
  }, []);

  function loadRunDetails(ver, setter) {
    fetch(`${API_BASE}/runs/${ver}`)
      .then((r) => {
        if (!r.ok) throw new Error("Run not found");
        return r.json();
      })
      .then(setter)
      .catch(() => { });
  }

  async function handleAsk(e) {
    e.preventDefault();
    if (!question.trim()) return;
    setLoadingAsk(true);
    setAskError("");
    try {
      const resp = await fetch(`${API_BASE}/ask`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question, document_set: docSet, version }),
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

  const filteredCases = (selectedRun?.cases || []).filter((c) => {
    if (typeFilter !== "all" && c.case_type !== typeFilter) return false;
    if (statusFilter === "passed" && !c.passed) return false;
    if (statusFilter === "failed" && c.passed) return false;
    return true;
  });

  return (
    <div className="app">
      <header className="topbar">
        <div>
          <span className="badge">Demonstration project</span>
          <h1>AI Assistant &amp; Evaluation Harness</h1>
        </div>
        <nav className="tabs">
          {TABS.map((t) => (
            <button
              key={t}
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
            <p className="disclaimer">
              Notice: Answers are AI-generated from public documents for demonstration only and are not legal advice.
            </p>
            <form onSubmit={handleAsk} className="ask-form">
              <div className="row">
                <label>
                  Document set
                  <select value={docSet} onChange={(e) => setDocSet(e.target.value)}>
                    <option value="all">All public sets</option>
                    {docs.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.id} ({d.chunks} chunks)
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Assistant version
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
              <button type="submit" disabled={loadingAsk}>
                {loadingAsk ? "Searching sources..." : "Ask assistant"}
              </button>
            </form>

            {askError && <p className="error">{askError}</p>}

            {askResult && (
              <div className="answer-box">
                <div className="answer-meta">
                  <span className={askResult.refused ? "pill warn" : "pill ok"}>
                    {askResult.refused ? "Refused (out of scope)" : "Answered with citations"}
                  </span>
                  <span>Version: {askResult.version}</span>
                  <span>Latency: {askResult.latency_s}s</span>
                </div>
                <p className="answer-text">{askResult.answer}</p>
                {askResult.citations?.length > 0 && (
                  <div className="citations">
                    <h3>Citations</h3>
                    {askResult.citations.map((c) => (
                      <div key={c.index} className="citation">
                        <strong>[{c.index}] {c.doc_id} — {c.section}</strong>
                        <p>{c.excerpt}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </section>
        )}

        {tab === "Overview" && (
          <section className="card">
            <h2>Evaluation Overview {selectedRun ? `(${selectedRun.version})` : ""}</h2>
            {!selectedRun ? (
              <p>No evaluation runs found yet. Run <code>harness run --suite core --version v2</code>.</p>
            ) : (
              <>
                <div className="stats-grid">
                  <div className="stat">
                    <span className="stat-label">Pass Rate</span>
                    <span className="stat-val">{selectedRun.pass_rate}%</span>
                  </div>
                  <div className="stat">
                    <span className="stat-label">Cases Passed</span>
                    <span className="stat-val">{selectedRun.passed_cases} / {selectedRun.total_cases}</span>
                  </div>
                  {Object.entries(selectedRun.metrics || {}).map(([k, v]) => (
                    <div key={k} className="stat">
                      <span className="stat-label">{k.replace("_", " ")}</span>
                      <span className="stat-val">{v}%</span>
                    </div>
                  ))}
                </div>
              </>
            )}
          </section>
        )}

        {tab === "Cases" && (
          <section className="card">
            <div className="row between">
              <h2>Test Cases ({filteredCases.length})</h2>
              <div className="row">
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
                    <td>{c.id}</td>
                    <td>{c.case_type}</td>
                    <td>{c.question}</td>
                    <td>{(c.expected_facts || []).join(", ") || "Refusal"}</td>
                    <td>{c.actual_answer}</td>
                    <td>
                      <span className={c.passed ? "pill ok" : "pill warn"}>
                        {c.passed ? "PASS" : "FAIL"}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}

        {tab === "Compare" && (
          <section className="card">
            <h2>Version Comparison (v1 vs v2)</h2>
            {!v1Run || !v2Run ? (
              <p>Run both v1 and v2 to compare metrics.</p>
            ) : (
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
                  <tr>
                    <td><strong>Overall Pass Rate</strong></td>
                    <td>{v1Run.pass_rate}%</td>
                    <td>{v2Run.pass_rate}%</td>
                    <td className={v2Run.pass_rate >= v1Run.pass_rate ? "pos" : "neg"}>
                      {(v2Run.pass_rate - v1Run.pass_rate).toFixed(2)}%
                    </td>
                  </tr>
                  {Object.keys(v2Run.metrics || {}).map((m) => {
                    const a = v1Run.metrics?.[m] ?? 0;
                    const b = v2Run.metrics?.[m] ?? 0;
                    const delta = b - a;
                    return (
                      <tr key={m}>
                        <td>{m}</td>
                        <td>{a}%</td>
                        <td>{b}%</td>
                        <td className={delta > 0 ? "pos" : delta < 0 ? "neg" : ""}>
                          {delta > 0 ? `+${delta.toFixed(2)}%` : `${delta.toFixed(2)}%`}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </section>
        )}
      </main>
    </div>
  );
}
