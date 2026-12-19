import 'dotenv/config';
import { z } from 'zod';

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().default(5000),
  CLIENT_URL: z.string().url().default('http://localhost:5173'),
  SERVER_URL: z.string().url().default('http://localhost:5000'),
  MONGODB_URI: z.string().min(1).default('mongodb://127.0.0.1:27017/email_secretary'),
  CLERK_PUBLISHABLE_KEY: z.string().min(1, 'CLERK_PUBLISHABLE_KEY is required'),
  CLERK_SECRET_KEY: z.string().min(1, 'CLERK_SECRET_KEY is required'),
  GOOGLE_CLIENT_ID: z.string().min(1, 'GOOGLE_CLIENT_ID is required'),
  GOOGLE_CLIENT_SECRET: z.string().min(1, 'GOOGLE_CLIENT_SECRET is required'),
  GOOGLE_REDIRECT_URI: z.string().url().default('http://localhost:5000/api/gmail/callback'),
  ENCRYPTION_KEY: z
    .string()
    .regex(/^[0-9a-fA-F]{64}$/, 'ENCRYPTION_KEY must be 64 hex characters (32 bytes)'),
  OAUTH_STATE_SECRET: z.string().min(16, 'OAUTH_STATE_SECRET must be at least 16 chars'),
  GROQ_API_KEY: z.string().optional().default(''),
  GROQ_DEFAULT_MODEL: z.string().default('openai/gpt-oss-20b'),
  GROQ_TTS_MODEL: z.string().default('canopylabs/orpheus-v1-english'),
  EMAIL_FETCH_LIMIT: z.coerce.number().int().min(1).max(50).default(10),
  TELEPHONY_PROVIDER: z.enum(['mock', 'twilio']).default('mock'),
  TWILIO_ACCOUNT_SID: z.string().optional().default(''),
  TWILIO_AUTH_TOKEN: z.string().optional().default(''),
  TWILIO_FROM_NUMBER: z.string().optional().default(''),
  PUBLIC_BASE_URL: z.string().url().optional().or(z.literal('')).default(''),
  CALL_MIN_GAP_MINUTES: z.coerce.number().int().min(1).max(240).default(10),
  SUMMARY_MAX_WORDS: z.coerce.number().int().min(40).max(140).default(110),
});

// In tests we skip the strict check so unit tests of pure functions can import modules.
const parsed = schema.safeParse(process.env);
if (!parsed.success && process.env.NODE_ENV !== 'test') {
  const lines = parsed.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`);
  console.error(`\nInvalid environment configuration (check backend/.env):\n${lines.join('\n')}\n`);
  process.exit(1);
}

export const env = parsed.success ? parsed.data : schema.partial().parse(process.env);
