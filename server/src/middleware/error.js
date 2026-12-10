import { env } from '../config/env.js';

export function notFound(req, res) {
  res.status(404).json({ error: `Route ${req.method} ${req.originalUrl} not found` });
}

// Express 5 forwards rejected promises from async handlers here, so controllers just throw.
export function errorHandler(err, _req, res, _next) {
  let status = err.status || err.statusCode || 500;
  let message = err.message;

  if (err.code === 11000) {
    status = 409;
    message = 'That record already exists';
  } else if (err.name === 'ValidationError') {
    status = 400; // a Mongoose schema check the zod layer didn't cover
  } else if (err.type === 'entity.parse.failed') {
    message = 'Request body is not valid JSON';
  }

  if (status >= 500) {
    if (!env.isTest) console.error(err);
    message = 'Something went wrong on our side';
  }
  res.status(status).json({ error: message, ...(err.details && { details: err.details }) });
}
