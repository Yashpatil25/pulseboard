import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import { usePolling } from '../hooks/usePolling';
import StatusBadge from '../components/StatusBadge';
import MonitorForm from '../components/MonitorForm';
import { timeAgo, uptime, ms, intervalLabel, duration } from '../format';

async function loadDashboard() {
  const [{ monitors }, { incidents }] = await Promise.all([api('/monitors'), api('/incidents?status=open')]);
  return { monitors, incidents };
}

export default function Dashboard() {
  const { data, error, loading, reload } = usePolling(loadDashboard);
  const [adding, setAdding] = useState(false);

  if (loading) return <div className="center muted">Loading monitors…</div>;
  if (!data) return <div className="alert error">{error.message}</div>;

  const { monitors, incidents } = data;
  const count = (s) => monitors.filter((m) => m.status === s).length;
  const withUptime = monitors.filter((m) => m.uptime24h != null);
  const avgUptime = withUptime.length
    ? Math.round((withUptime.reduce((sum, m) => sum + m.uptime24h, 0) / withUptime.length) * 100) / 100
    : null;

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Monitors</h1>
          <p className="muted">Checked automatically · refreshes every 15 s</p>
        </div>
        <button className="btn primary" onClick={() => setAdding(true)}>+ Add monitor</button>
      </div>

      {error && <div className="alert warn">Couldn’t refresh: {error.message}. Showing the last known data.</div>}

      {incidents.length > 0 && (
        <section className="card incident-banner" aria-live="polite">
          <h2>⚠ {incidents.length} ongoing incident{incidents.length > 1 && 's'}</h2>
          {incidents.map((i) => (
            <Link key={i._id} to={`/monitors/${i.monitor?._id}`} className="incident-row">
              <b>{i.monitor?.name}</b>
              <span className="muted">{i.cause}</span>
              <span className="muted">down for {duration(i.durationMs)}</span>
            </Link>
          ))}
        </section>
      )}

      <section className="tiles">
        <Tile label="Monitors" value={monitors.length} />
        <Tile label="Up" value={count('up')} tone="up" />
        <Tile label="Down" value={count('down')} tone={count('down') ? 'down' : undefined} />
        <Tile label="Avg uptime (24h)" value={uptime(avgUptime)} />
      </section>

      {monitors.length === 0 ? (
        <section className="card empty">
          <h2>No monitors yet</h2>
          <p className="muted">Add a website or API endpoint and PulseBoard will check it on a schedule, record response times and open an incident when it goes down.</p>
          <button className="btn primary" onClick={() => setAdding(true)}>Add your first monitor</button>
        </section>
      ) : (
        <section className="card table-card">
          <table>
            <thead>
              <tr>
                <th>Status</th>
                <th>Name</th>
                <th className="hide-sm">Uptime 24h</th>
                <th className="hide-sm">Avg response</th>
                <th className="hide-sm">Every</th>
                <th>Last check</th>
              </tr>
            </thead>
            <tbody>
              {monitors.map((m) => (
                <tr key={m._id}>
                  <td><StatusBadge status={m.status} /></td>
                  <td>
                    <Link to={`/monitors/${m._id}`} className="monitor-link">{m.name}</Link>
                    <div className="muted small truncate">{m.url}</div>
                  </td>
                  <td className="hide-sm">{uptime(m.uptime24h)}</td>
                  <td className="hide-sm">{ms(m.avgResponseMs24h)}</td>
                  <td className="hide-sm">{intervalLabel(m.intervalSec)}</td>
                  <td className="muted">{timeAgo(m.lastCheckedAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {adding && <MonitorForm onClose={() => setAdding(false)} onSaved={() => { setAdding(false); reload(); }} />}
    </>
  );
}

function Tile({ label, value, tone }) {
  return (
    <div className={`card tile ${tone ?? ''}`}>
      <div className="muted small">{label}</div>
      <div className="tile-value">{value}</div>
    </div>
  );
}
