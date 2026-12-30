import KpiCard from "./KpiCard.jsx";

export default function OverviewTab({ runs, selectedVersion, onSelectVersion, run }) {
  return (
    <section>
      <div className="section-bar">
        <div>
          <h2 className="subhead">Evaluation Summary</h2>
          <p className="muted">50-case core suite · CI gate requires ≥ 85% on v2</p>
        </div>
        {runs.length > 0 && (
          <select value={selectedVersion} onChange={(e) => onSelectVersion(e.target.value)}>
            {runs.map((r) => (
              <option key={r.version} value={r.version}>
                {r.version} ({r.pass_rate}%)
              </option>
            ))}
          </select>
        )}
      </div>

      {!run ? (
        <p className="muted">No evaluation runs found yet.</p>
      ) : (
        <div className="kpi-grid">
          <KpiCard label={`Pass rate (${run.version})`} value={run.pass_rate}>
            {run.passed_cases} of {run.total_cases} cases
          </KpiCard>
          {Object.entries(run.metrics || {}).map(([name, value]) => (
            <KpiCard key={name} label={name.replace("_", " ")} value={value} />
          ))}
        </div>
      )}
    </section>
  );
}
