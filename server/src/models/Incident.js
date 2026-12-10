import mongoose from 'mongoose';

const incidentSchema = new mongoose.Schema({
  monitor: { type: mongoose.Schema.Types.ObjectId, ref: 'Monitor', required: true },
  owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  cause: String,
  startedAt: { type: Date, default: () => new Date() },
  resolvedAt: { type: Date, default: null },
});

incidentSchema.index({ monitor: 1, startedAt: -1 });
incidentSchema.index({ owner: 1, resolvedAt: 1 });
// At most one open incident per monitor, enforced by the database, not just app logic.
incidentSchema.index(
  { monitor: 1 },
  { unique: true, partialFilterExpression: { resolvedAt: null }, name: 'one_open_incident_per_monitor' }
);

incidentSchema.virtual('durationMs').get(function () {
  return (this.resolvedAt ?? new Date()) - this.startedAt;
});
incidentSchema.set('toJSON', { virtuals: true });

export const Incident = mongoose.model('Incident', incidentSchema);
