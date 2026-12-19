import mongoose from 'mongoose';
import { PRIORITIES, TASK_STATUSES } from '../constants/index.js';

const taskSchema = new mongoose.Schema(
  {
    clerkUserId: { type: String, required: true, index: true },
    title: { type: String, required: true },
    description: String,
    // Normalised title used for duplicate detection.
    fingerprint: { type: String, required: true },
    emailId: { type: mongoose.Schema.Types.ObjectId, ref: 'Email' },
    relatedEmailIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Email' }],
    deadline: Date,
    deadlineUncertain: { type: Boolean, default: false },
    priority: { type: String, enum: PRIORITIES, default: 'P2' },
    status: { type: String, enum: TASK_STATUSES, default: 'PENDING' },
  },
  { timestamps: true },
);

taskSchema.index({ clerkUserId: 1, status: 1, deadline: 1 });
// Same task text from the same user is never created twice.
taskSchema.index({ clerkUserId: 1, fingerprint: 1 }, { unique: true });

export const Task = mongoose.model('Task', taskSchema);
