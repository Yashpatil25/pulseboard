import { Check } from '../models/Check.js';
import { Incident } from '../models/Incident.js';
import { Monitor } from '../models/Monitor.js';
import { assertPublicTarget } from './urlGuard.js';

/** Makes one HTTP request and reports whether the target looks healthy. Never throws. */
export async function performCheck({ url, method, timeoutMs }) {
  const started = performance.now();
  try {
    await assertPublicTarget(url);
    // redirect: 'manual' so a public URL can't bounce us to an internal one.
    const res = await fetch(url, { method, redirect: 'manual', signal: AbortSignal.timeout(timeoutMs) });
    const responseMs = Math.round(performance.now() - started);
    await res.body?.cancel(); // we only need the status, don't download the page
    const ok = res.status < 400; // 2xx and 3xx count as up
    return { ok, statusCode: res.status, responseMs, error: ok ? undefined : `HTTP ${res.status}` };
  } catch (err) {
    const error = err.name === 'TimeoutError' ? `Timed out after ${timeoutMs} ms` : err.cause?.code || err.cause?.message || err.message; // fetch hides the real reason in .cause
    return { ok: false, error };
  }
}

/** Saves a check result, updates the monitor's live status and opens/resolves incidents. */
export async function recordResult(monitor, result, now = new Date()) {
  const updated = await Monitor.updateOne(
    { _id: monitor._id, isPaused: false }, // skip if paused or deleted mid-check
    { status: result.ok ? 'up' : 'down', lastCheckedAt: now, lastResponseMs: result.responseMs ?? null, lastError: result.error ?? null }
  );
  if (updated.matchedCount === 0) return;

  await Check.create({ monitor: monitor._id, createdAt: now, ...result });

  if (result.ok) {
    await Incident.updateOne({ monitor: monitor._id, resolvedAt: null }, { resolvedAt: now });
    return;
  }
  try {
    await Incident.create({ monitor: monitor._id, owner: monitor.owner, cause: result.error, startedAt: now });
  } catch (err) {
    if (err.code !== 11000) throw err; // 11000 = an incident is already open, which is expected
  }
}

export async function checkMonitor(monitor) {
  const result = await performCheck(monitor);
  await recordResult(monitor, result);
  return result;
}
