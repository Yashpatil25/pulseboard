import { describe, it, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { app, startDb, stopDb, clearDb, signup } from './helpers.js';

describe('Auth API', () => {
  before(startDb);
  after(stopDb);
  beforeEach(clearDb);

  it('registers a user and never returns the password hash', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Yash', email: '  YASH@Example.com ', password: 'password123' });

    assert.equal(res.status, 201);
    assert.ok(res.body.token);
    assert.equal(res.body.user.email, 'yash@example.com'); // trimmed + lowercased
    assert.equal(res.body.user.passwordHash, undefined);
  });

  it('rejects a duplicate email with 409', async () => {
    await signup('dup@example.com');
    const res = await request(app).post('/api/auth/register').send({ name: 'Again', email: 'dup@example.com', password: 'password123' });
    assert.equal(res.status, 409);
  });

  it('validates input and reports the failing field', async () => {
    const res = await request(app).post('/api/auth/register').send({ name: 'Y', email: 'not-an-email', password: 'short' });
    assert.equal(res.status, 400);
    const fields = res.body.details.map((d) => d.field);
    assert.deepEqual(fields.sort(), ['email', 'name', 'password']);
  });

  it('logs in with the right password and rejects the wrong one', async () => {
    await signup('login@example.com');

    const ok = await request(app).post('/api/auth/login').send({ email: 'login@example.com', password: 'password123' });
    assert.equal(ok.status, 200);
    assert.ok(ok.body.token);

    const bad = await request(app).post('/api/auth/login').send({ email: 'login@example.com', password: 'wrong-password' });
    assert.equal(bad.status, 401);
    assert.equal(bad.body.error, 'Invalid email or password');

    const unknown = await request(app).post('/api/auth/login').send({ email: 'nobody@example.com', password: 'password123' });
    assert.equal(unknown.body.error, bad.body.error); // no hint about which emails exist
  });

  it('protects /me with a bearer token', async () => {
    const { auth } = await signup();
    assert.equal((await request(app).get('/api/auth/me').set(auth)).status, 200);
    assert.equal((await request(app).get('/api/auth/me')).status, 401);
    assert.equal((await request(app).get('/api/auth/me').set({ Authorization: 'Bearer forged.token.here' })).status, 401);
  });

  it('returns 400 for malformed JSON instead of crashing', async () => {
    const res = await request(app).post('/api/auth/login').set('Content-Type', 'application/json').send('{"email": ');
    assert.equal(res.status, 400);
    assert.equal(res.body.error, 'Request body is not valid JSON');
  });
});
