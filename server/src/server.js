import mongoose from 'mongoose';
import { env, assertEnv } from './config/env.js';
import { createApp } from './app.js';
import { startScheduler } from './services/scheduler.js';

assertEnv();
await mongoose.connect(env.mongoUri);
console.log('MongoDB connected');

const server = createApp().listen(env.port, () => console.log(`API listening on http://localhost:${env.port}`));
const stopScheduler = startScheduler();

// Let in-flight requests finish and close the DB connection cleanly on Ctrl+C or a redeploy.
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    stopScheduler();
    server.close(() => mongoose.disconnect().then(() => process.exit(0)));
  });
}
