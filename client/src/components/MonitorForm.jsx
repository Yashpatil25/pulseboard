import { useState } from 'react';
import { api } from '../api';
import Modal from './Modal';
import { FieldError, fieldErrors } from './FieldError';
import { normaliseUrl } from '../format';

const INTERVALS = [
  [30, 'Every 30 seconds'],
  [60, 'Every minute'],
  [300, 'Every 5 minutes'],
  [900, 'Every 15 minutes'],
];
const TIMEOUTS = [5000, 10000, 20000, 30000];

/** Create a monitor, or edit one when `monitor` is passed. */
export default function MonitorForm({ monitor, onClose, onSaved }) {
  const [form, setForm] = useState({
    name: monitor?.name ?? '',
    url: monitor?.url ?? '',
    method: monitor?.method ?? 'GET',
    intervalSec: monitor?.intervalSec ?? 60,
    timeoutMs: monitor?.timeoutMs ?? 10000,
  });
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  const set = (key, cast = String) => (e) => setForm({ ...form, [key]: cast(e.target.value) });

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const body = { ...form, url: normaliseUrl(form.url) };
    setForm(body); // show the cleaned URL if the server still rejects it
    try {
      const res = monitor
        ? await api(`/monitors/${monitor._id}`, { method: 'PATCH', body })
        : await api('/monitors', { method: 'POST', body });
      onSaved(res.monitor);
    } catch (err) {
      setError(err);
      setBusy(false);
    }
  }

  const errs = fieldErrors(error);
  return (
    <Modal title={monitor ? 'Edit monitor' : 'Add a monitor'} onClose={onClose}>
      <form onSubmit={submit} noValidate>
        {error && !errs.name && !errs.url && <div className="alert error" role="alert">{error.message}</div>}
        <label>
          Name
          <input value={form.name} onChange={set('name')} placeholder="Marketing site" autoFocus maxLength={80} />
          <FieldError errors={errs} field="name" />
        </label>
        <label>
          URL to check
          <input value={form.url} onChange={set('url')} placeholder="https://example.com/health" inputMode="url" />
          <FieldError errors={errs} field="url" />
        </label>
        <div className="row-3">
          <label>
            Method
            <select value={form.method} onChange={set('method')}>
              <option>GET</option>
              <option>HEAD</option>
            </select>
          </label>
          <label>
            Check
            <select value={form.intervalSec} onChange={set('intervalSec', Number)}>
              {INTERVALS.map(([v, label]) => <option key={v} value={v}>{label}</option>)}
            </select>
          </label>
          <label>
            Timeout
            <select value={form.timeoutMs} onChange={set('timeoutMs', Number)}>
              {TIMEOUTS.map((v) => <option key={v} value={v}>{v / 1000} s</option>)}
            </select>
          </label>
        </div>
        <p className="muted small">A check counts as <b>up</b> when the URL answers with a 2xx or 3xx status before the timeout.</p>
        <div className="modal-actions">
          <button type="button" className="btn ghost" onClick={onClose}>Cancel</button>
          <button className="btn primary" disabled={busy}>{busy ? 'Saving…' : monitor ? 'Save changes' : 'Start monitoring'}</button>
        </div>
      </form>
    </Modal>
  );
}
