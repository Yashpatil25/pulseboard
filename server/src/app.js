import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import mongoose from 'mongoose';
import { env } from './config/env.js';
import { authRouter } from './routes/auth.routes.js';
import { monitorRouter, incidentRouter } from './routes/monitor.routes.js';
import { notFound, errorHandler } from './middleware/error.js';

// Built separately from server.js so tests can use the app without opening a port.
export function createApp() {
  const app = express();
  app.set('trust proxy', 1); // behind Render's proxy; needed for correct client IPs in rate limiting
  app.use(helmet());
  // Browsers send the origin without a trailing slash, so normalise "https://x.app/ " to "https://x.app".
  app.use(cors({ origin: env.clientOrigin.split(',').map((o) => o.trim().replace(/\/+$/, '')) }));
  app.use(express.json({ limit: '20kb' }));

  app.get('/api/health', (_req, res) =>
    res.json({ status: 'ok', db: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected' })
  );
  app.use('/api/auth', authRouter);
  app.use('/api/monitors', monitorRouter);
  app.use('/api/incidents', incidentRouter);

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
