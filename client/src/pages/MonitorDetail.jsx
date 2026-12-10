import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../api';
import { usePolling } from '../hooks/usePolling';
import StatusBadge from '../components/StatusBadge';
import MonitorForm from '../components/MonitorForm';
import LatencyChart from '../components/LatencyChart';
import { timeAgo, uptime, ms, intervalLabel, duration } from '../format';

export default function MonitorDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(null); // which action is running
  const [actionError, setActionError] = useState(null);

  const { data, error, loading, reload, setData } = usePolling(async () => {
    const [{ monitor }, { checks }, { incidents }] = await Promise.all([
      api(`/monitors/${id}`),
      api(`/monitors/${id}/checks?hours=24`),
      api(`/monitors/${id}/incidents`),
    ]);
    return { monitor, checks, incidents };
  });

  if (loading) return <div className="center muted">Loading…</div>;
  if (!data) {
    return (
      <div className="card empty">
        <h2>{error.status === 404 ? 'Monitor not found' : 'Could not load this monitor'}</h2>
        <p className="muted">{error.message}</p>
        <Link to="/" className="btn">← Back to dashboard</Link>
      </div>
    );
  }

  const { monitor, checks, incidents } = data;

  async function run(action, fn) {
    setBusy(action);
    setActionError(null);
    try {
      await fn();
    } catch (err) {
      setActionError(err.message);
    } finally {
      setBusy(null);
    }
  }

  const checkNow = () => run('check', async () => {
    await api(`/monitors/${id}/check`, { method: 'POST' });
    await reload();
  });
  const togglePause = () => run('pause', async () => {
    const res = await api(`/monitors/${id}`, { method: 'PATCH', body: { isPaused: !monitor.isPaused } });
    setData({ ...data, monitor: res.monitor });
    await reload();
  });
  const remove = () => {
    if (!window.confirm(`Delete "${monitor.name}" and all of its history? This cannot be undone.`)) return;
    run('delete', async () => {
      await api(`/monitors/${id}`, { method: 'DELETE' });
      navigate('/');
    });
  };

  return (
    <>
      <Link to="/" className="muted small back">← All monitors</Link>
      <div className="page-head">
        <div>
          <h1 className="title-row">{monitor.name} <StatusBadge status={monitor.status} /></h1>
          <a href={monitor.url} target="_blank" rel="noreferrer" className="muted small">{monitor.method} {monitor.url} ↗</a>
        </div>
        <div className="actions">
          <button className="btn" onClick={checkNow} disabled={!!busy || monitor.isPaused}>
            {busy === 'check' ? 'Checking…' : 'Check now'}
          </button>
          <button className="btn" onClick={togglePause} disabled={!!busy}>{monitor.isPaused ? 'Resume' : 'Pause'}</button>
          <button className="btn" onClick={() => setEditing(true)} disabled={!!busy}>Edit</button>
          <button className="btn danger" onClick={remove} disabled={!!busy}>Delete</button>
        </div>
      </div>

      {actionError && <div className="alert error" role="alert">{actionError}</div>}
      {monitor.status === 'down' && monitor.lastError && (
        <div className="alert error">Last check failed: <b>{monitor.lastError}</b></div>
      )}

      <section className="tiles">
        <Tile label="Uptime (24h)" value={uptime(monitor.uptime24h)} />
        <Tile label="Avg response (24h)" value={ms(monitor.avgResponseMs24h)} />
        <Tile label="Last response" value={ms(monitor.lastResponseMs)} />
        <Tile label="Last check" value={timeAgo(monitor.lastCheckedAt)} sub={`every ${intervalLabel(monitor.intervalSec)}`} />
      </section>

      <section className="card">
        <h2>Response time · last 24 hours</h2>
        <LatencyChart checks={checks} />
        <CheckStrip checks={checks.slice(-60)} />
      </section>

      <section className="card">
        <h2>Incidents</h2>
        {incidents.length === 0 ? (
          <p className="muted">No incidents recorded. 🎉</p>
        ) : (
          <table>
            <thead>
              <tr><th>Status</th><th>Started</th><th>Duration</th><th>Cause</th></tr>
            </thead>
            <tbody>
              {incidents.map((i) => (
                <tr key={i._id}>
                  <td>{i.resolvedAt ? <span className="badge up"><span className="dot" />Resolved</span> : <span className="badge down"><span className="dot" />Ongoing</span>}</td>
                  <td>{new Date(i.startedAt).toLocaleString()}</td>
                  <td>{duration(i.durationMs)}</td>
                  <td className="muted">{i.cause}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {editing && (
        <MonitorForm
          monitor={monitor}
          onClose={() => setEditing(false)}
          onSaved={() => { setEditing(false); reload(); }}
        />
      )}
    </>
  );
}

function Tile({ label, value, sub }) {
  return (
    <div className="card tile">
      <div className="muted small">{label}</div>
      <div className="tile-value">{value}</div>
      {sub && <div className="muted small">{sub}</div>}
    </div>
  );
}

/** Status-page style bar: one block per recent check, green or red. */
function CheckStrip({ checks }) {
  if (!checks.length) return null;
  return (
    <div className="strip" aria-label="Recent checks">
      {checks.map((c) => (
        <span
          key={c._id}
          className={c.ok ? 'up' : 'down'}
          title={`${new Date(c.createdAt).toLocaleTimeString()}: ${c.ok ? `${c.responseMs} ms` : c.error}`}
        />
      ))}
    </div>
  );
}
