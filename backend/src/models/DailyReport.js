import mongoose from 'mongoose';

const dailyReportSchema = new mongoose.Schema(
  {
    clerkUserId: { type: String, required: true, index: true },
    type: { type: String, enum: ['DAILY', 'URGENT', 'ON_DEMAND'], default: 'ON_DEMAND' },
    periodStart: Date,
    periodEnd: Date,
    stats: {
      total: Number,
      important: Number,
      urgent: Number,
      promotional: Number,
      spam: Number,
      tasksExtracted: Number,
      pendingTasks: Number,
      upcomingDeadlines: Number,
    },
    script: { type: String, required: true }, // the <1 minute spoken text
    wordCount: Number,
    audio: {
      status: { type: String, enum: ['NONE', 'READY', 'FAILED'], default: 'NONE' },
      file: String, // relative path inside backend/storage/audio
      durationSeconds: Number,
      provider: String,
      voice: String,
      characters: Number,
      error: String,
    },
    sourceEmailIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Email' }],
  },
  { timestamps: true },
);

dailyReportSchema.index({ clerkUserId: 1, createdAt: -1 });

export const DailyReport = mongoose.model('DailyReport', dailyReportSchema);
