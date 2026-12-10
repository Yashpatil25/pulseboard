import { Incident } from '../models/Incident.js';

/** Recent incidents across all of the user's monitors; ?status=open for ongoing ones only. */
export async function listIncidents(req, res) {
  const filter = { owner: req.userId };
  if (req.query.status === 'open') filter.resolvedAt = null;

  const incidents = await Incident.find(filter)
    .sort({ startedAt: -1 })
    .limit(20)
    .populate('monitor', 'name url');
  res.json({ incidents });
}
