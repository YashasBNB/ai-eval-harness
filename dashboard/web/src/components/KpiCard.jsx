export default function KpiCard({ label, value, children }) {
  return (
    <div className="kpi">
      <div className="kpi-label">{label}</div>
      <div className="kpi-value">{value}%</div>
      {children && <div className="muted">{children}</div>}
    </div>
  );
}
