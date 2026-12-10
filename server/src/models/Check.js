import mongoose from 'mongoose';

export const CHECK_RETENTION_DAYS = 7;

const checkSchema = new mongoose.Schema({
  monitor: { type: mongoose.Schema.Types.ObjectId, ref: 'Monitor', required: true },
  ok: { type: Boolean, required: true },
  statusCode: Number,
  responseMs: Number,
  error: String,
  createdAt: { type: Date, default: () => new Date() },
});

checkSchema.index({ monitor: 1, createdAt: -1 });
// MongoDB deletes old checks itself, so storage stays bounded (Atlas free tier is 512 MB).
checkSchema.index({ createdAt: 1 }, { expireAfterSeconds: CHECK_RETENTION_DAYS * 24 * 3600 });

export const Check = mongoose.model('Check', checkSchema);
