import { useState } from "react";
import AskTab from "./components/AskTab.jsx";
import CasesTab from "./components/CasesTab.jsx";
import CompareTab from "./components/CompareTab.jsx";
import Footer from "./components/Footer.jsx";
import Header from "./components/Header.jsx";
import OverviewTab from "./components/OverviewTab.jsx";
import { useAsk } from "./hooks/useAsk.js";
import { useRuns } from "./hooks/useRuns.js";

const TABS = [
  { id: "Ask", label: "Ask" },
  { id: "Overview", label: "Overview" },
  { id: "Cases", label: "Cases" },
  { id: "Compare", label: "Compare" },
];

export default function App() {
  const [tab, setTab] = useState("Ask");
  const [filters, setFilters] = useState({ type: "all", status: "all", search: "" });
  const ask = useAsk();
  const { runs, selectedVersion, selectVersion, selectedRun, v1Run, v2Run } = useRuns();

  return (
    <div className="page">
      <Header tabs={TABS} activeTab={tab} onSelect={setTab} selectedRun={selectedRun} />
      <main className="container main">
        {tab === "Ask" && <AskTab ask={ask} />}
        {tab === "Overview" && (
          <OverviewTab
            runs={runs}
            selectedVersion={selectedVersion}
            onSelectVersion={selectVersion}
            run={selectedRun}
          />
        )}
        {tab === "Cases" && (
          <CasesTab run={selectedRun} filters={filters} onFiltersChange={setFilters} />
        )}
        {tab === "Compare" && <CompareTab v1Run={v1Run} v2Run={v2Run} />}
      </main>
      <Footer />
    </div>
  );
}
