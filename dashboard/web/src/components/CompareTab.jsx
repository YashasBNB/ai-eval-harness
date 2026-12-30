import MetricRow from "./MetricRow.jsx";

export default function CompareTab({ v1Run, v2Run }) {
  return (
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
              {Object.keys(v2Run.metrics || {}).map((name) => (
                <MetricRow
                  key={name}
                  name={name}
                  before={v1Run.metrics?.[name] ?? 0}
                  after={v2Run.metrics?.[name] ?? 0}
                />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
