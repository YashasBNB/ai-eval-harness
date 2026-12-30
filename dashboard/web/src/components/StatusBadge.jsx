export default function StatusBadge({ ok, children }) {
  return <span className={ok ? "status pass" : "status fail"}>{children}</span>;
}
