import mongoose from 'mongoose';

export const INTERVALS = [30, 60, 300, 900]; // seconds
export const METHODS = ['GET', 'HEAD'];

const monitorSchema = new mongoose.Schema(
  {
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    url: { type: String, required: true, trim: true },
    method: { type: String, enum: METHODS, default: 'GET' },
    intervalSec: { type: Number, enum: INTERVALS, default: 60 },
    timeoutMs: { type: Number, min: 1000, max: 30_000, default: 10_000 },
    isPaused: { type: Boolean, default: false },

    // Denormalised latest state so the dashboard doesn't have to scan checks.
    status: { type: String, enum: ['pending', 'up', 'down', 'paused'], default: 'pending' },
    lastCheckedAt: Date,
    lastResponseMs: Number,
    lastError: String,
    nextCheckAt: { type: Date, default: () => new Date() },
  },
  { timestamps: true }
);

// The scheduler's hot query: "which active monitors are due?"
monitorSchema.index({ isPaused: 1, nextCheckAt: 1 });

export const Monitor = mongoose.model('Monitor', monitorSchema);
