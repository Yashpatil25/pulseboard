import { describe, it, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { app, startDb, stopDb, clearDb, signup } from './helpers.js';
import { Check } from '../src/models/Check.js';
import { Incident } from '../src/models/Incident.js';

const site = { name: 'Example', url: 'https://example.com' };

describe('Monitors API', () => {
  before(startDb);
  after(stopDb);
  beforeEach(clearDb);

  it('creates a monitor with sensible defaults', async () => {
    const { auth } = await signup();
    const res = await request(app).post('/api/monitors').set(auth).send(site);

    assert.equal(res.status, 201);
    assert.equal(res.body.monitor.status, 'pending');
    assert.equal(res.body.monitor.intervalSec, 60);
    assert.equal(res.body.monitor.method, 'GET');
  });

  it('rejects bad URLs, protocols and intervals', async () => {
    const { auth } = await signup();
    for (const body of [
      { ...site, url: 'not a url' },
      { ...site, url: 'ftp://example.com' },
      { ...site, intervalSec: 45 },
      { ...site, timeoutMs: 50 },
      { url: 'https://example.com' },
    ]) {
      const res = await request(app).post('/api/monitors').set(auth).send(body);
      assert.equal(res.status, 400, `expected 400 for ${JSON.stringify(body)}`);
    }
  });

  it("never shows or changes another user's monitors", async () => {
    const alice = await signup('alice@example.com');
    const bob = await signup('bob@example.com');
    const { body } = await request(app).post('/api/monitors').set(alice.auth).send(site);
    const id = body.monitor._id;

    assert.equal((await request(app).get('/api/monitors').set(bob.auth)).body.monitors.length, 0);
    assert.equal((await request(app).get(`/api/monitors/${id}`).set(bob.auth)).status, 404);
    assert.equal((await request(app).patch(`/api/monitors/${id}`).set(bob.auth).send({ name: 'hacked' })).status, 404);
    assert.equal((await request(app).delete(`/api/monitors/${id}`).set(bob.auth)).status, 404);
    assert.equal((await request(app).get(`/api/monitors/${id}`).set(alice.auth)).body.monitor.name, 'Example');
  });

  it('PATCH changes only the fields sent', async () => {
    const { auth } = await signup();
    const { body } = await request(app).post('/api/monitors').set(auth).send({ ...site, intervalSec: 300 });

    const res = await request(app).patch(`/api/monitors/${body.monitor._id}`).set(auth).send({ name: 'Renamed' });
    assert.equal(res.status, 200);
    assert.equal(res.body.monitor.name, 'Renamed');
    assert.equal(res.body.monitor.intervalSec, 300); // not reset to the default
  });

  it('pausing sets status to paused and closes an open incident', async () => {
    const { auth } = await signup();
    const { body } = await request(app).post('/api/monitors').set(auth).send(site);
    const id = body.monitor._id;
    await Incident.create({ monitor: id, owner: body.monitor.owner, cause: 'HTTP 500' });

    const res = await request(app).patch(`/api/monitors/${id}`).set(auth).send({ isPaused: true });
    assert.equal(res.body.monitor.status, 'paused');
    assert.equal(await Incident.countDocuments({ monitor: id, resolvedAt: null }), 0);

    const resumed = await request(app).patch(`/api/monitors/${id}`).set(auth).send({ isPaused: false });
    assert.equal(resumed.body.monitor.status, 'pending');
  });

  it('deleting a monitor also deletes its checks and incidents', async () => {
    const { auth } = await signup();
    const { body } = await request(app).post('/api/monitors').set(auth).send(site);
    const id = body.monitor._id;
    await Check.create({ monitor: id, ok: true, statusCode: 200, responseMs: 40 });
    await Incident.create({ monitor: id, owner: body.monitor.owner, cause: 'x', resolvedAt: new Date() });

    assert.equal((await request(app).delete(`/api/monitors/${id}`).set(auth)).status, 204);
    assert.equal(await Check.countDocuments({ monitor: id }), 0);
    assert.equal(await Incident.countDocuments({ monitor: id }), 0);
  });

  it('computes 24h uptime and average response time', async () => {
    const { auth } = await signup();
    const { body } = await request(app).post('/api/monitors').set(auth).send(site);
    const id = body.monitor._id;
    await Check.create([
      { monitor: id, ok: true, statusCode: 200, responseMs: 100 },
      { monitor: id, ok: true, statusCode: 200, responseMs: 200 },
      { monitor: id, ok: true, statusCode: 200, responseMs: 300 },
      { monitor: id, ok: false, error: 'Timed out' }, // no responseMs: excluded from the average
      { monitor: id, ok: true, responseMs: 9999, createdAt: new Date(Date.now() - 48 * 3600_000) }, // too old
    ]);

    const m = (await request(app).get(`/api/monitors/${id}`).set(auth)).body.monitor;
    assert.equal(m.checks24h, 4);
    assert.equal(m.uptime24h, 75);
    assert.equal(m.avgResponseMs24h, 200);
  });

  it('returns 404 for malformed ids and unknown routes', async () => {
    const { auth } = await signup();
    assert.equal((await request(app).get('/api/monitors/not-an-id').set(auth)).status, 404);
    assert.equal((await request(app).get('/api/nope').set(auth)).status, 404);
  });

  it('requires login for every monitor route', async () => {
    assert.equal((await request(app).get('/api/monitors')).status, 401);
    assert.equal((await request(app).post('/api/monitors').send(site)).status, 401);
  });
});
