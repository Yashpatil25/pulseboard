import { z } from 'zod';
import { INTERVALS, METHODS } from '../models/Monitor.js';

const email = z.string().trim().toLowerCase().pipe(z.email({ error: 'Enter a valid email address' }));

export const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(60),
  email,
  password: z.string().min(8, 'Password must be at least 8 characters').max(72), // bcrypt ignores bytes past 72
});

export const loginSchema = z.object({
  email,
  password: z.string().min(1, 'Password is required'),
});

// No defaults here: PATCH must not reset fields the client didn't send.
const monitorFields = {
  name: z.string().trim().min(1, 'Name is required').max(80),
  url: z.string().trim().pipe(z.url({ protocol: /^https?$/, error: 'Enter a valid http:// or https:// URL' })),
  method: z.enum(METHODS),
  intervalSec: z.literal(INTERVALS, { error: `Interval must be one of ${INTERVALS.join(', ')} seconds` }),
  timeoutMs: z.number().int().min(1000, 'Timeout must be at least 1000 ms').max(30_000, 'Timeout must be at most 30000 ms'),
};

export const createMonitorSchema = z.object({
  ...monitorFields,
  method: monitorFields.method.default('GET'),
  intervalSec: monitorFields.intervalSec.default(60),
  timeoutMs: monitorFields.timeoutMs.default(10_000),
});

export const updateMonitorSchema = z
  .object({ ...monitorFields, isPaused: z.boolean() })
  .partial()
  .refine((body) => Object.keys(body).length > 0, 'Send at least one field to update');
