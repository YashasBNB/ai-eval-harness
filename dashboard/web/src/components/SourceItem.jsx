export default function SourceItem({ citation: c }) {
  return (
    <li className="source-item">
      <details open={c.index === 1}>
        <summary>
          <span className="source-title">
            <strong>[{c.index}] {c.section}</strong>
            <span className="muted"> — {c.doc_id}</span>
          </span>
          <span className="muted mono">{c.score}</span>
        </summary>
        <p className="source-excerpt">{c.excerpt}</p>
      </details>
    </li>
  );
}
