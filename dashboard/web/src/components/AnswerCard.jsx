import StatusBadge from "./StatusBadge.jsx";

export default function AnswerCard({ result }) {
  return (
    <article className="answer">
      <div className="answer-head">
        <StatusBadge ok={!result.refused}>
          {result.refused ? "Refused — out of scope" : "Answered from sources"}
        </StatusBadge>
        <span className="muted mono">
          {result.version} · {result.latency_s}s
        </span>
      </div>
      <p className="answer-body">{result.answer}</p>
    </article>
  );
}
