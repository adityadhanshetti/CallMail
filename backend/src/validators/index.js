import { z } from 'zod';
import { CATEGORIES, PRIORITIES, LLM_MODELS, TTS_VOICES } from '../constants/index.js';

const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:mm');

export const preferencesSchema = z
  .object({
    phone: z.object({ countryCode: z.string().length(2).toUpperCase(), number: z.string().min(5).max(20) }).optional(),
    callConsent: z.boolean().optional(),
    preferredCallTime: hhmm.optional(),
    timezone: z.string().min(1).max(60).optional(),
    dailyBriefing: z.boolean().optional(),
    urgentNotifications: z.boolean().optional(),
    urgentCooldownMinutes: z.number().int().min(15).max(1440).optional(),
    retentionDays: z.number().int().min(1).max(365).optional(),
    ai: z
      .object({
        groqApiKey: z.string().max(200).optional(),
        model: z.enum(LLM_MODELS).optional(),
        summaryLanguage: z.literal('en').optional(), // Orpheus English voices only for now
        voice: z.enum(TTS_VOICES).optional(),
        processingFrequencyMinutes: z.number().int().min(5).max(1440).optional(),
      })
      .optional(),
  })
  .strict();

export const emailQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(20),
  category: z.enum(CATEGORIES).optional(),
  priority: z.enum(PRIORITIES).optional(),
  q: z.string().max(100).optional(),
  from: z.string().max(100).optional(),
});

export const summaryBodySchema = z.object({ hours: z.number().int().min(1).max(168).default(24), withAudio: z.boolean().default(false) });

export const callBodySchema = z.object({ reportId: z.string().regex(/^[0-9a-fA-F]{24}$/).optional() });
