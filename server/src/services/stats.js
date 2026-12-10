import { Check } from '../models/Check.js';

const DAY_MS = 24 * 3600 * 1000;

/** Uptime % and average response time over the last 24 h, keyed by monitor id. */
export async function last24hStats(monitorIds) {
  const rows = await Check.aggregate([
    { $match: { monitor: { $in: monitorIds }, createdAt: { $gte: new Date(Date.now() - DAY_MS) } } },
    {
      $group: {
        _id: '$monitor',
        total: { $sum: 1 },
        up: { $sum: { $cond: ['$ok', 1, 0] } },
        avgMs: { $avg: '$responseMs' }, // $avg skips checks with no response (timeouts)
      },
    },
  ]);
  return new Map(
    rows.map((r) => [
      String(r._id),
      { checks24h: r.total, uptime24h: Math.round((r.up / r.total) * 10000) / 100, avgResponseMs24h: r.avgMs && Math.round(r.avgMs) },
    ])
  );
}

export const EMPTY_STATS = { checks24h: 0, uptime24h: null, avgResponseMs24h: null };
