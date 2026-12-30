const API_BASE = import.meta.env.VITE_API_BASE || "/api";

async function request(path, options) {
  const resp = await fetch(`${API_BASE}${path}`, options);
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    throw new Error(typeof data.detail === "string" ? data.detail : "Request failed");
  }
  return data;
}

export const fetchDocuments = () => request("/documents").then((d) => d.document_sets || []);
export const fetchRuns = () => request("/runs").then((d) => d.runs || []);
export const fetchRun = (version) => request(`/runs/${version}`);
export const askQuestion = (question, documentSet, version) =>
  request("/ask", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ question, document_set: documentSet, version }),
  });
