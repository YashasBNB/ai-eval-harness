export default function CaseFilters({ filters, onChange }) {
  const update = (key, value) => onChange({ ...filters, [key]: value });

  return (
    <div className="filters">
      <input
        type="search"
        placeholder="Filter by ID or text…"
        value={filters.search}
        onChange={(e) => update("search", e.target.value)}
      />
      <select value={filters.type} onChange={(e) => update("type", e.target.value)}>
        <option value="all">All types</option>
        <option value="direct_fact">Direct fact</option>
        <option value="multi_passage">Multi-passage</option>
        <option value="out_of_scope">Out of scope</option>
        <option value="trick_premise">Trick premise</option>
        <option value="language">Language (FI/SV)</option>
      </select>
      <select value={filters.status} onChange={(e) => update("status", e.target.value)}>
        <option value="all">All statuses</option>
        <option value="passed">Passed</option>
        <option value="failed">Failed</option>
      </select>
    </div>
  );
}
