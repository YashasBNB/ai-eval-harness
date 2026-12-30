export default function MetricRow({ name, before, after }) {
  const delta = after - before;
  const tone = delta > 0 ? "pass-text" : delta < 0 ? "fail-text" : "muted";
  return (
    <tr>
      <td className="cap">{name.replace("_", " ")}</td>
      <td className="mono">{before}%</td>
      <td className="mono">{after}%</td>
      <td className={`${tone} mono`}>
        {delta > 0 ? "+" : ""}
        {delta.toFixed(2)}%
      </td>
    </tr>
  );
}
