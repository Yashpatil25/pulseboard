import { describe, it, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { app, startDb, stopDb, clearDb, signup } from './helpers.js';
import { Incident } from '../src/models/Incident.js';

const site = { name: 'Example', url: 'https://example.com' };

describe('Incidents API', () => {
  before(startDb);
  after(stopDb);
  beforeEach(clearDb);

  it("never shows one user's incidents to another", async () => {
    const alice = await signup('alice@example.com');
    const bob = await signup('bob@example.com');
    const a = (await request(app).post('/api/monitors').set(alice.auth).send(site)).body.monitor;
    const b = (await request(app).post('/api/monitors').set(bob.auth).send({ ...site, name: 'Bob site' })).body.monitor;
    const aInc = await Incident.create({ monitor: a._id, owner: a.owner, cause: 'HTTP 500' });
    const bInc = await Incident.create({ monitor: b._id, owner: b.owner, cause: 'Timed out' });

    const forAlice = (await request(app).get('/api/incidents').set(alice.auth)).body.incidents;
    assert.deepEqual(forAlice.map((i) => i._id), [String(aInc._id)]);
    assert.equal(forAlice[0].monitor._id, a._id);
    assert.equal(forAlice[0].monitor.name, 'Example'); // monitor is populated with name + url

    const forBob = (await request(app).get('/api/incidents').set(bob.auth)).body.incidents;
    assert.deepEqual(forBob.map((i) => i._id), [String(bInc._id)]);
    assert.equal(forBob[0].monitor._id, b._id);
  });

  it('?status=open returns only ongoing incidents; no filter returns all, newest first', async () => {
    const { auth } = await signup();
    const m = (await request(app).post('/api/monitors').set(auth).send(site)).body.monitor;
    const resolved = await Incident.create({
      monitor: m._id, owner: m.owner, cause: 'x',
      startedAt: new Date(Date.now() - 3600_000), resolvedAt: new Date(Date.now() - 1800_000),
    });
    const open = await Incident.create({ monitor: m._id, owner: m.owner, cause: 'HTTP 500' });

    const openOnly = (await request(app).get('/api/incidents?status=open').set(auth)).body.incidents;
    assert.deepEqual(openOnly.map((i) => i._id), [String(open._id)]);
    assert.equal(openOnly[0].resolvedAt, null);

    const all = (await request(app).get('/api/incidents').set(auth)).body.incidents;
    assert.deepEqual(all.map((i) => i._id), [String(open._id), String(resolved._id)]);
  });

  it('requires login', async () => {
    assert.equal((await request(app).get('/api/incidents')).status, 401);
  });
});
