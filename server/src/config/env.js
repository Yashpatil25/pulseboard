// All environment configuration in one place, validated at startup so a
// missing secret fails fast instead of breaking the first request.
const isTest = process.env.NODE_ENV === 'test';

export const env = {
  port: Number(process.env.PORT) || 5000,
  mongoUri: process.env.MONGODB_URI,
  jwtSecret: process.env.JWT_SECRET || (isTest ? 'test-secret' : undefined),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
  // Lets the checker hit localhost / private IPs. Off in production to block SSRF.
  allowPrivateTargets: process.env.ALLOW_PRIVATE_TARGETS === 'true' || isTest,
  schedulerTickMs: Number(process.env.SCHEDULER_TICK_MS) || 10_000,
  isTest,
};

export function assertEnv() {
  const missing = ['mongoUri', 'jwtSecret'].filter((k) => !env[k]);
  if (missing.length) {
    throw new Error(`Missing required env vars: ${missing.join(', ')} (see .env.example)`);
  }
}
