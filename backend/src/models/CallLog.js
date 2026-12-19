import mongoose from 'mongoose';

const callLogSchema = new mongoose.Schema(
  {
    clerkUserId: { type: String, required: true },
    reportId: { type: mongoose.Schema.Types.ObjectId, ref: 'DailyReport' },
    kind: { type: String, enum: ['BRIEFING', 'URGENT'], default: 'BRIEFING' },
    trigger: { type: String, enum: ['USER', 'SCHEDULE', 'URGENT_EMAIL'], required: true },
    provider: { type: String, required: true },
    providerCallId: String,
    toMasked: String, // "+91 ••••• •3210" - the full number is never stored in the log
    status: { type: String, enum: ['QUEUED', 'RINGING', 'IN_PROGRESS', 'COMPLETED', 'BUSY', 'NO_ANSWER', 'FAILED', 'CANCELED'], default: 'QUEUED' },
    deliveredWith: { type: String, enum: ['AUDIO', 'SCRIPT'] }, // Groq voice vs provider's own voice
    scriptPreview: String,
    durationSeconds: Number,
    dayKey: String, // user-local YYYY-MM-DD, used to make scheduled briefings once-a-day
    error: String,
  },
  { timestamps: true },
);

callLogSchema.index({ clerkUserId: 1, createdAt: -1 });
callLogSchema.index({ clerkUserId: 1, trigger: 1, dayKey: 1 });

export const CallLog = mongoose.model('CallLog', callLogSchema);
