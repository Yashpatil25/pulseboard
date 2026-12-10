import './setup-env.js';
import http from 'node:http';
import mongoose from 'mongoose';
import request from 'supertest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { createApp } from '../src/app.js';

export const app = createApp();
let mongo;

/** Real MongoDB in memory: tests exercise actual queries and indexes, not mocks. */
export async function startDb() {
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
  await mongoose.connection.syncIndexes(); // unique / partial indexes must exist for the tests
}

export async function stopDb() {
  await mongoose.disconnect();
  await mongo.stop();
}

export async function clearDb() {
  await Promise.all(Object.values(mongoose.connection.collections).map((c) => c.deleteMany({})));
}

export async function signup(email = 'yash@example.com') {
  const res = await request(app).post('/api/auth/register').send({ name: 'Test User', email, password: 'password123' });
  return { token: res.body.token, user: res.body.user, auth: { Authorization: `Bearer ${res.body.token}` } };
}

/** A tiny local site to monitor: /ok -> 200, /fail -> 500, /slow -> answers after 2 s. */
export async function startTargetServer() {
  const server = http.createServer((req, res) => {
    if (req.url === '/slow') return setTimeout(() => res.end('late'), 2000);
    res.statusCode = req.url === '/fail' ? 500 : 200;
    res.end('hello');
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  return { base, close: () => { server.closeAllConnections(); return new Promise((r) => server.close(r)); } };
}
