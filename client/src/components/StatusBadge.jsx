const LABELS = { up: 'Up', down: 'Down', pending: 'Pending', paused: 'Paused' };

export default function StatusBadge({ status }) {
  return (
    <span className={`badge ${status}`}>
      <span className="dot" aria-hidden="true" />
      {LABELS[status] ?? status}
    </span>
  );
}
