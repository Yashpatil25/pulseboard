import mongoose from 'mongoose';
import { Monitor } from '../models/Monitor.js';
import { Check } from '../models/Check.js';
import { Incident } from '../models/Incident.js';
import { assertPublicTarget } from '../services/urlGuard.js';
import { checkMonitor } from '../services/checker.js';
import { last24hStats, EMPTY_STATS } from '../services/stats.js';
import { HttpError } from '../utils/httpError.js';

/** Loads a monitor only if it belongs to the logged-in user; otherwise 404 (not 403, to avoid leaking ids). */
async function loadOwnedMonitor(req) {
  const { id } = req.params;
  const monitor = mongoose.isValidObjectId(id) && (await Monitor.findOne({ _id: id, owner: req.userId }));
  if (!monitor) throw new HttpError(404, 'Monitor not found');
  return monitor;
}

async function assertUrlAllowed(url) {
  try {
    await assertPublicTarget(url);
  } catch (err) {
    throw new HttpError(400, err.code === 'ENOTFOUND' ? 'That hostname could not be resolved' : err.message);
  }
}

const withStats = (monitor, stats) => ({ ...monitor.toJSON(), ...(stats.get(String(monitor._id)) ?? EMPTY_STATS) });

export async function listMonitors(req, res) {
  const monitors = await Monitor.find({ owner: req.userId }).sort({ createdAt: -1 });
  const stats = await last24hStats(monitors.map((m) => m._id));
  res.json({ monitors: monitors.map((m) => withStats(m, stats)) });
}

export async function createMonitor(req, res) {
  await assertUrlAllowed(req.body.url);
  // nextCheckAt defaults to now, so the scheduler checks it on its next tick.
  const monitor = await Monitor.create({ ...req.body, owner: req.userId });
  res.status(201).json({ monitor: withStats(monitor, new Map()) });
}

export async function getMonitor(req, res) {
  const monitor = await loadOwnedMonitor(req);
  res.json({ monitor: withStats(monitor, await last24hStats([monitor._id])) });
}

export async function updateMonitor(req, res) {
  const monitor = await loadOwnedMonitor(req);
  const changes = req.body;
  if (changes.url && changes.url !== monitor.url) await assertUrlAllowed(changes.url);

  const now = new Date();
  if ('isPaused' in changes && changes.isPaused !== monitor.isPaused) {
    monitor.status = changes.isPaused ? 'paused' : 'pending';
    // An outage can't continue while nobody is watching, so pausing closes it.
    if (changes.isPaused) await Incident.updateOne({ monitor: monitor._id, resolvedAt: null }, { resolvedAt: now });
  }
  if (changes.url || changes.intervalSec || changes.isPaused === false) monitor.nextCheckAt = now; // re-check promptly

  Object.assign(monitor, changes);
  await monitor.save();
  res.json({ monitor: withStats(monitor, await last24hStats([monitor._id])) });
}

export async function deleteMonitor(req, res) {
  const monitor = await loadOwnedMonitor(req);
  await Promise.all([
    monitor.deleteOne(),
    Check.deleteMany({ monitor: monitor._id }),
    Incident.deleteMany({ monitor: monitor._id }),
  ]);
  res.status(204).end();
}

export async function listChecks(req, res) {
  const monitor = await loadOwnedMonitor(req);
  // shortcut: returns raw points and caps the range at 24 h; bucket with $dateTrunc if longer ranges are needed.
  const hours = Math.min(Math.max(Number(req.query.hours) || 24, 1), 24);
  const checks = await Check.find({ monitor: monitor._id, createdAt: { $gte: new Date(Date.now() - hours * 3600_000) } })
    .sort({ createdAt: 1 })
    .limit(3000)
    .select('-monitor -__v');
  res.json({ checks });
}

export async function listMonitorIncidents(req, res) {
  const monitor = await loadOwnedMonitor(req);
  const incidents = await Incident.find({ monitor: monitor._id }).sort({ startedAt: -1 }).limit(50);
  res.json({ incidents });
}

export async function runCheckNow(req, res) {
  const monitor = await loadOwnedMonitor(req);
  if (monitor.isPaused) throw new HttpError(409, 'Resume the monitor before running a check');

  const result = await checkMonitor(monitor);
  const fresh = await Monitor.findById(monitor._id);
  res.json({ result, monitor: withStats(fresh, await last24hStats([fresh._id])) });
}
