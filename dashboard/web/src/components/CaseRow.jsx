import StatusBadge from "./StatusBadge.jsx";

export default function CaseRow({ item }) {
  return (
    <tr>
      <td className="mono">{item.id}</td>
      <td className="muted">{item.case_type}</td>
      <td>{item.question}</td>
      <td className="muted">{(item.expected_facts || []).join(", ") || "Refusal"}</td>
      <td className="answer-col">{item.actual_answer}</td>
      <td>
        <StatusBadge ok={item.passed}>{item.passed ? "PASS" : "FAIL"}</StatusBadge>
      </td>
    </tr>
  );
}
