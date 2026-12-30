import ExampleList from "./ExampleList.jsx";

export default function QuestionForm({ ask }) {
  const { docs, question, setQuestion, docSet, setDocSet, version, setVersion, loading, submit, askExample } = ask;

  function handleSubmit(e) {
    e.preventDefault();
    submit();
  }

  return (
    <form onSubmit={handleSubmit} className="form">
      <div className="form-row">
        <label className="field">
          <span>Document set</span>
          <select value={docSet} onChange={(e) => setDocSet(e.target.value)}>
            <option value="all">All public sets</option>
            {docs.map((d) => (
              <option key={d.id} value={d.id}>
                {d.id} ({d.chunks} passages)
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Version</span>
          <select value={version} onChange={(e) => setVersion(e.target.value)}>
            <option value="v2">v2 (current)</option>
            <option value="v1">v1 (baseline)</option>
            <option value="v3">v3 (structured output)</option>
          </select>
        </label>
      </div>

      <label className="field">
        <span>Question</span>
        <textarea
          rows={3}
          placeholder="Ask in English, Finnish, or Swedish…"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
        />
      </label>

      <div className="form-actions">
        <button type="submit" className="btn" disabled={loading || !question.trim()}>
          {loading ? "Searching sources…" : "Ask"}
        </button>
        <ExampleList onSelect={askExample} />
      </div>
    </form>
  );
}
