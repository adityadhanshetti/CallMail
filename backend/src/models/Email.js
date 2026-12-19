import mongoose from 'mongoose';
import { CATEGORIES, PRIORITIES } from '../constants/index.js';

const analysisSchema = new mongoose.Schema(
  {
    category: { type: String, enum: CATEGORIES },
    priority: { type: String, enum: PRIORITIES },
    importanceScore: Number,
    summary: String,
    actionRequired: Boolean,
    recommendedAction: String,
    importantDates: [{ label: String, date: String, uncertain: Boolean }],
    organizations: [String],
    financialInformation: [String],
    ruleReasons: [String], // which deterministic rules adjusted the priority
    source: { type: String, enum: ['LLM', 'RULES'] },
    model: String,
  },
  { _id: false },
);

const emailSchema = new mongoose.Schema(
  {
    clerkUserId: { type: String, required: true, index: true },
    gmailMessageId: { type: String, required: true },
    threadId: String,
    fromName: String,
    fromEmail: String,
    subject: String,
    snippet: String,
    receivedAt: { type: Date, index: true },
    labels: [String],
    bodyText: String, // cleaned plain text; purged after retentionDays
    attachments: [{ filename: String, mimeType: String, size: Number }],
    status: { type: String, enum: ['PENDING', 'PROCESSED', 'FAILED'], default: 'PENDING' },
    failureReason: String,
    analysis: analysisSchema,
    processedAt: Date,
  },
  { timestamps: true },
);

// Gmail message IDs are unique per user -> dedupe guarantee.
emailSchema.index({ clerkUserId: 1, gmailMessageId: 1 }, { unique: true });
emailSchema.index({ clerkUserId: 1, 'analysis.priority': 1, receivedAt: -1 });
emailSchema.index({ clerkUserId: 1, 'analysis.category': 1, receivedAt: -1 });

export const Email = mongoose.model('Email', emailSchema);
