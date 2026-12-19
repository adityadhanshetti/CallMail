import mongoose from 'mongoose';
import { LLM_MODELS, TTS_VOICES } from '../constants/index.js';

const preferenceSchema = new mongoose.Schema(
  {
    clerkUserId: { type: String, required: true, unique: true, index: true },

    // Phone + call consent. Phone is stored E.164 (e.g. +919876543210).
    phone: {
      countryCode: String, // ISO-3166 alpha-2, e.g. "IN"
      e164: String,
      callConsent: { type: Boolean, default: false },
      consentAt: Date,
    },
    preferredCallTime: { type: String, default: '08:00' }, // HH:mm, user's timezone
    timezone: { type: String, default: 'Asia/Kolkata' },
    dailyBriefing: { type: Boolean, default: true },
    urgentNotifications: { type: Boolean, default: true },
    urgentCooldownMinutes: { type: Number, default: 120 },

    ai: {
      groqApiKeyEncrypted: { type: String, select: false }, // never returned by the API
      model: { type: String, enum: LLM_MODELS, default: 'openai/gpt-oss-20b' },
      summaryLanguage: { type: String, default: 'en' },
      voice: { type: String, enum: TTS_VOICES, default: 'hannah' },
      processingFrequencyMinutes: { type: Number, default: 30, min: 5, max: 1440 },
    },

    retentionDays: { type: Number, default: 30, min: 1, max: 365 },
  },
  { timestamps: true },
);

export const UserPreference = mongoose.model('UserPreference', preferenceSchema);
