export const CATEGORIES = [
  'JOB_OPPORTUNITY',
  'EDUCATION',
  'WORK',
  'FINANCE',
  'PERSONAL',
  'IMPORTANT_NOTIFICATION',
  'GENERAL_NOTIFICATION',
  'PROMOTIONAL',
  'SPAM',
  'OTHER',
];

// Lower index = more urgent.
export const PRIORITIES = ['P0', 'P1', 'P2', 'P3', 'P4'];
export const TASK_STATUSES = ['PENDING', 'IN_PROGRESS', 'COMPLETED', 'OVERDUE', 'CANCELLED'];

// Groq Orpheus English voices (verified against console.groq.com/docs/text-to-speech/orpheus).
export const TTS_VOICES = ['autumn', 'diana', 'hannah', 'austin', 'daniel', 'troy'];

// Models offered in the settings dropdown (Groq production models with tool/JSON support).
export const LLM_MODELS = ['openai/gpt-oss-20b', 'openai/gpt-oss-120b', 'llama-3.3-70b-versatile', 'llama-3.1-8b-instant'];

// Orpheus rejects inputs over 200 characters.
export const TTS_MAX_CHARS = 200;
// A spoken briefing must stay under one minute (~150 wpm => 150 words is the hard ceiling).
export const MAX_BRIEFING_SECONDS = 60;
