export default function Tile({ label, value, tone, sub }) {
  return (
    <div className={`card tile ${tone ?? ''}`}>
      <div className="muted small">{label}</div>
      <div className="tile-value">{value}</div>
      {sub && <div className="muted small">{sub}</div>}
    </div>
  );
}
