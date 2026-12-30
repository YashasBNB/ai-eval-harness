import SourceItem from "./SourceItem.jsx";

export default function SourceList({ result }) {
  const citations = result?.citations || [];
  return (
    <aside className="sources-col">
      <h2 className="subhead">Sources{citations.length ? ` (${citations.length})` : ""}</h2>
      {!result ? (
        <p className="muted">Submit a question to view the retrieved passages and similarity scores.</p>
      ) : citations.length === 0 ? (
        <p className="muted">
          No passages met the confidence threshold, so the assistant refused rather than guessing.
        </p>
      ) : (
        <ol className="sources-list">
          {citations.map((c) => (
            <SourceItem key={c.index} citation={c} />
          ))}
        </ol>
      )}
    </aside>
  );
}
