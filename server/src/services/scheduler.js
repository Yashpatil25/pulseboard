import { Monitor } from '../models/Monitor.js';
import { checkMonitor } from './checker.js';
import { env } from '../config/env.js';

const BATCH_SIZE = 50;

/** Finds monitors whose next check is due and runs them in parallel. */
export async function runDueChecks(now = new Date()) {
  const due = await Monitor.find({ isPaused: false, nextCheckAt: { $lte: now } })
    .sort({ nextCheckAt: 1 })
    .limit(BATCH_SIZE)
    .select('_id intervalSec');

  const results = await Promise.allSettled(
    due.map(async ({ _id, intervalSec }) => {
      // Claim the monitor atomically by pushing nextCheckAt forward first. If two ticks
      // or two server instances overlap, only one of them gets the document back.
      const claimed = await Monitor.findOneAndUpdate(
        { _id, isPaused: false, nextCheckAt: { $lte: now } },
        { nextCheckAt: new Date(now.getTime() + intervalSec * 1000) },
        { returnDocument: 'after' }
      );
      if (claimed) await checkMonitor(claimed);
    })
  );
  results.filter((r) => r.status === 'rejected').forEach((r) => console.error('[scheduler]', r.reason));
  return due.length;
}

export function startScheduler() {
  let running = false;
  const timer = setInterval(async () => {
    if (running) return; // a slow batch shouldn't pile up ticks
    running = true;
    try {
      await runDueChecks();
    } catch (err) {
      console.error('[scheduler] tick failed:', err.message);
    } finally {
      running = false;
    }
  }, env.schedulerTickMs);
  return () => clearInterval(timer);
}
