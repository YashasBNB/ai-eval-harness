export default function Header({ tabs, activeTab, onSelect, selectedRun }) {
  return (
    <header className="header">
      <div className="container header-inner">
        <div>
          <h1 className="title">AI Assistant &amp; Evaluation Harness</h1>
        </div>
      </div>
      <div className="container">
        <nav className="nav" aria-label="Primary">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              className={activeTab === t.id ? "nav-link active" : "nav-link"}
              onClick={() => onSelect(t.id)}
            >
              {t.label}
              {t.id === "Overview" && selectedRun ? ` (${selectedRun.pass_rate}%)` : ""}
              {t.id === "Cases" && selectedRun ? ` (${selectedRun.total_cases})` : ""}
            </button>
          ))}
        </nav>
      </div>
    </header>
  );
}
