import { z } from 'zod';
import { CATEGORIES, PRIORITIES } from '../../constants/index.js';

export const taskSchema = z.object({
  title: z.string().min(3).max(120).describe('Short imperative task title'),
  description: z.string().max(300).describe('One sentence of detail taken from the email'),
  deadline: z
    .string()
    .nullable()
    .describe('ISO 8601 date/time ONLY if the email states an unambiguous deadline, otherwise null'),
  deadlineUncertain: z.boolean().describe('true if the email hints at a deadline that cannot be resolved to a date'),
});

export const emailAnalysisSchema = z.object({
  category: z.enum(CATEGORIES),
  priority: z.enum(PRIORITIES),
  importanceScore: z.number().int().min(0).max(100),
  summary: z.string().max(220).describe('One factual sentence. No invented details.'),
  actionRequired: z.boolean(),
  recommendedAction: z.string().max(140).describe('Empty string if no action is needed'),
  tasks: z.array(taskSchema).max(5),
  importantDates: z
    .array(z.object({ label: z.string().max(80), date: z.string().nullable(), uncertain: z.boolean() }))
    .max(5),
  organizations: z.array(z.string().max(80)).max(5),
  financialInformation: z.array(z.string().max(120)).max(5),
});

export const briefingSchema = z.object({
  script: z.string().min(20).describe('The spoken briefing, plain sentences, no markdown'),
});
