import CaseFilters from "./CaseFilters.jsx";
import CaseRow from "./CaseRow.jsx";

function matches(item, { type, status, search }) {
  if (type !== "all" && item.case_type !== type) return false;
  if (status === "passed" && !item.passed) return false;
  if (status === "failed" && item.passed) return false;
  const needle = search.trim() ? search.toLowerCase() : "";
  return [item.id, item.question, item.actual_answer || ""].some((text) =>
    text.toLowerCase().includes(needle)
  );
}

export default function CasesTab({ run, filters, onFiltersChange }) {
  const cases = (run?.cases || []).filter((item) => matches(item, filters));

  return (
    <section>
      <div className="section-bar">
        <h2 className="subhead">
          Test Cases ({cases.length} of {run?.total_cases || 0})
        </h2>
        <CaseFilters filters={filters} onChange={onFiltersChange} />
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
            {cases.map((item) => (
              <CaseRow key={item.id} item={item} />
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
