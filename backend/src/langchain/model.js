import { ChatGroq } from '@langchain/groq';
import { env } from '../config/env.js';
import { AppError } from '../utils/errors.js';

/** Builds a Groq chat model with the user's own key (preferred) or the server fallback key. */
export function createChatModel({ apiKey, model, temperature = 0 }) {
  const key = apiKey || env.GROQ_API_KEY;
  if (!key) throw new AppError('No Groq API key configured. Add one in Settings.', 412, 'GROQ_KEY_MISSING');
  return new ChatGroq({ apiKey: key, model: model || env.GROQ_DEFAULT_MODEL, temperature, maxRetries: 3 });
}
