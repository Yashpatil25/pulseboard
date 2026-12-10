import { describe, it, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { app, startDb, stopDb, clearDb, signup, startTargetServer } from './helpers.js';
import { performCheck, recordResult } from '../src/services/checker.js';
import { runDueChecks } from '../src/services/scheduler.js';
import { Monitor } from '../src/models/Monitor.js';
import { Check } from '../src/models/Check.js';
import { Incident } from '../src/models/Incident.js';

describe('Uptime checker, incidents and scheduler', () => {
  let target;
  before(async () => {
    await startDb();
    target = await startTargetServer();
  });
  after(async () => {
    await target.close();
    await stopDb();
  });
  beforeEach(clearDb);

  async function makeMonitor(path, extra = {}) {
    const { user } = await signup(`u${Date.now()}${Math.random()}@example.com`);
    return Monitor.create({ owner: user._id, name: path, url: target.base + path, ...extra });
  }

  it('marks a 200 response as up and measures latency', async () => {
    const r = await performCheck({ url: `${target.base}/ok`, method: 'GET', timeoutMs: 5000 });
    assert.equal(r.ok, true);
    assert.equal(r.statusCode, 200);
    assert.ok(r.responseMs >= 0);
  });

  it('marks a 500 response as down', async () => {
    const r = await performCheck({ url: `${target.base}/fail`, method: 'GET', timeoutMs: 5000 });
    assert.equal(r.ok, false);
    assert.equal(r.error, 'HTTP 500');
  });

  it('marks a slow response as down with a timeout message', async () => {
    const r = await performCheck({ url: `${target.base}/slow`, method: 'GET', timeoutMs: 1000 });
    assert.equal(r.ok, false);
    assert.match(r.error, /Timed out after 1000 ms/);
  });

  it('reports a connection failure without throwing', async () => {
    const closed = await startTargetServer();
    await closed.close(); // nothing listens on this port any more
    const r = await performCheck({ url: closed.base, method: 'GET', timeoutMs: 2000 });
    assert.equal(r.ok, false);
    assert.equal(r.error, 'ECONNREFUSED');
  });

  it('opens one incident per outage and resolves it on recovery', async () => {
    const monitor = await makeMonitor('/ok');
    await recordResult(monitor, { ok: false, error: 'HTTP 500' });
    await recordResult(monitor, { ok: false, error: 'HTTP 500' }); // still down: no second incident

    let incidents = await Incident.find({ monitor: monitor._id });
    assert.equal(incidents.length, 1);
    assert.equal(incidents[0].resolvedAt, null);
    assert.equal((await Monitor.findById(monitor._id)).status, 'down');

    await recordResult(monitor, { ok: true, statusCode: 200, responseMs: 30 });
    incidents = await Incident.find({ monitor: monitor._id });
    assert.ok(incidents[0].resolvedAt, 'incident should be resolved');
    assert.equal((await Monitor.findById(monitor._id)).status, 'up');
    assert.equal(await Check.countDocuments({ monitor: monitor._id }), 3);
  });

  it('ignores results for a monitor paused during the check', async () => {
    const monitor = await makeMonitor('/ok', { isPaused: true, status: 'paused' });
    await recordResult(monitor, { ok: false, error: 'HTTP 500' });
    assert.equal(await Check.countDocuments(), 0);
    assert.equal(await Incident.countDocuments(), 0);
  });

  it('scheduler checks due monitors once, skips paused ones, and schedules the next run', async () => {
    const due = await makeMonitor('/ok');
    const paused = await makeMonitor('/ok', { isPaused: true });
    const later = await makeMonitor('/ok', { nextCheckAt: new Date(Date.now() + 60_000) });

    const now = new Date();
    // Two overlapping runs must not double-check the same monitor.
    await Promise.all([runDueChecks(now), runDueChecks(now)]);

    assert.equal(await Check.countDocuments({ monitor: due._id }), 1);
    assert.equal(await Check.countDocuments({ monitor: paused._id }), 0);
    assert.equal(await Check.countDocuments({ monitor: later._id }), 0);
    const after = await Monitor.findById(due._id);
    assert.equal(after.status, 'up');
    assert.equal(after.nextCheckAt.getTime(), now.getTime() + 60_000);
  });

  it('POST /:id/check runs a check immediately', async () => {
    const { auth } = await signup('runner@example.com');
    const { body } = await request(app).post('/api/monitors').set(auth).send({ name: 'Broken', url: `${target.base}/fail` });

    const res = await request(app).post(`/api/monitors/${body.monitor._id}/check`).set(auth);
    assert.equal(res.status, 200);
    assert.equal(res.body.result.ok, false);
    assert.equal(res.body.monitor.status, 'down');

    const open = await request(app).get('/api/incidents?status=open').set(auth);
    assert.equal(open.body.incidents.length, 1);
    assert.equal(open.body.incidents[0].monitor.name, 'Broken');
  });
});
