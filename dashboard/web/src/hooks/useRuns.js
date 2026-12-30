import { useEffect, useState } from "react";
import { fetchRun, fetchRuns } from "../api.js";

/** Loads the saved evaluation runs and tracks which one is selected. */
export function useRuns() {
  const [runs, setRuns] = useState([]);
  const [selectedVersion, setSelectedVersion] = useState("v2");
  const [selectedRun, setSelectedRun] = useState(null);
  const [v1Run, setV1Run] = useState(null);
  const [v2Run, setV2Run] = useState(null);

  function loadRun(version, setter) {
    fetchRun(version).then(setter).catch(() => {});
  }

  function selectVersion(version) {
    setSelectedVersion(version);
    loadRun(version, setSelectedRun);
  }

  useEffect(() => {
    fetchRuns()
      .then((list) => {
        setRuns(list);
        const latest = list.find((r) => r.version === "v2") || list[0];
        if (latest) selectVersion(latest.version);
        if (list.some((r) => r.version === "v1")) loadRun("v1", setV1Run);
        if (list.some((r) => r.version === "v2")) loadRun("v2", setV2Run);
      })
      .catch(() => {});
  }, []);

  return { runs, selectedVersion, selectVersion, selectedRun, v1Run, v2Run };
}
