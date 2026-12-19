import mongoose from 'mongoose';

const integrationSchema = new mongoose.Schema(
  {
    clerkUserId: { type: String, required: true, index: true },
    provider: { type: String, enum: ['gmail'], required: true },
    accountEmail: String,
    status: { type: String, enum: ['CONNECTED', 'DISCONNECTED', 'ERROR'], default: 'CONNECTED' },
    scopes: [String],
    // Encrypted at rest (AES-256-GCM) and excluded from queries by default.
    refreshTokenEncrypted: { type: String, select: false },
    lastHistoryId: String,
    lastSyncAt: Date,
    lastError: String,
  },
  { timestamps: true },
);

integrationSchema.index({ clerkUserId: 1, provider: 1 }, { unique: true });

export const Integration = mongoose.model('Integration', integrationSchema);
